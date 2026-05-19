import assert from "node:assert/strict";
import test from "node:test";
import { readMany, readOne } from "../helpers/postgres.mjs";
import { requestJson, runtimeConfig, waitFor } from "../helpers/runtime.mjs";
import {
  registerTenantAndLogin,
  startTenantOnboarding,
  waitForOnboardingStatus
} from "../helpers/scenarios.mjs";
import { startService, stopService, withServiceStopped } from "../helpers/resilience.mjs";

test("tenant onboarding completes through saga and persists cross-service state", async () => {
  const setup = await registerTenantAndLogin({ slugPrefix: "saga-ok" });
  const tenantId = setup.login.body.tenant.id;

  const tenant = await readOne(
    "tenant_db",
    "SELECT status FROM tenants WHERE id = $1::uuid",
    [tenantId]
  );
  assert.equal(tenant?.status, "ACTIVE");

  const subscription = await readOne(
    "billing_db",
    "SELECT plan_code, status FROM subscriptions WHERE tenant_id = $1::uuid ORDER BY created_at DESC LIMIT 1",
    [tenantId]
  );
  assert.equal(subscription?.plan_code, "FREE");
  assert.equal(subscription?.status, "ACTIVE");

  const usageLimits = await readMany(
    "usage_db",
    "SELECT metric FROM tenant_plan_limits WHERE tenant_id = $1::uuid AND enabled = true",
    [tenantId]
  );
  assert.ok(usageLimits.length > 0);

  const outboxEvent = await readOne(
    "orchestrator_db",
    "SELECT event_type, status FROM outbox_events WHERE aggregate_id = $1::uuid ORDER BY created_at DESC LIMIT 1",
    [tenantId]
  );
  assert.equal(outboxEvent?.event_type, "TenantOnboardingCompleted");
  assert.equal(outboxEvent?.status, "PUBLISHED");
});

test("tenant onboarding compensates when billing remains unavailable", async () => {
  await withServiceStopped("billing-service", async () => {
    const onboarding = await startTenantOnboarding({ slugPrefix: "saga-comp" });
    const status = await waitForOnboardingStatus(onboarding.sagaId, {
      acceptedStatuses: ["COMPENSATED"],
      timeoutMs: 90_000,
      label: `compensated onboarding ${onboarding.tenantSlug}`
    });
    assert.equal(status.status, "COMPENSATED");

    const saga = await readOne(
      "orchestrator_db",
      "SELECT aggregate_id::text AS tenant_id FROM saga_instances WHERE id = $1::uuid",
      [onboarding.sagaId]
    );
    assert.ok(saga?.tenant_id);

    const authTenant = await readOne(
      "auth_db",
      "SELECT status FROM tenant_workspaces WHERE id = $1::uuid",
      [saga.tenant_id]
    );
    assert.equal(authTenant?.status, "ONBOARDING_FAILED");

    const tenant = await readOne(
      "tenant_db",
      "SELECT status FROM tenants WHERE id = $1::uuid",
      [saga.tenant_id]
    );
    assert.equal(tenant?.status, "ONBOARDING_FAILED");

    const activeSubscription = await readOne(
      "billing_db",
      "SELECT id::text AS id FROM subscriptions WHERE tenant_id = $1::uuid AND status = 'ACTIVE' LIMIT 1",
      [saga.tenant_id]
    );
    assert.equal(activeSubscription, null);
  });
});

test("tenant onboarding retries a transient billing outage and completes", async () => {
  await stopService("billing-service");
  let billingStarted = false;
  try {
    const onboarding = await startTenantOnboarding({ slugPrefix: "saga-retry" });

    await waitFor(
      "billing step first failure",
      async () => {
        const failedStep = await readOne(
          "orchestrator_db",
          `
            SELECT attempts
            FROM saga_steps
            WHERE saga_instance_id = $1::uuid
              AND name = 'CREATE_SUBSCRIPTION'
              AND status = 'FAILED'
          `,
          [onboarding.sagaId]
        );
        assert.ok(failedStep);
        return failedStep;
      },
      { timeoutMs: 20_000, intervalMs: 500 }
    );

    await startService("billing-service");
    billingStarted = true;
    const status = await waitForOnboardingStatus(onboarding.sagaId, {
      acceptedStatuses: ["COMPLETED"],
      rejectedStatuses: ["COMPENSATED", "COMPENSATION_FAILED"],
      timeoutMs: 90_000,
      label: `retried onboarding ${onboarding.tenantSlug}`
    });
    assert.equal(status.status, "COMPLETED");
  } finally {
    if (!billingStarted) {
      await startService("billing-service");
    }
  }
});

test("tenant onboarding idempotency returns the same saga and rejects conflicting payloads", async () => {
  const config = runtimeConfig();
  const onboarding = await startTenantOnboarding({ slugPrefix: "saga-idem" });

  const repeated = await requestJson(`${config.gatewayBaseUrl}/auth/register-company`, {
    method: "POST",
    headers: { "Idempotency-Key": onboarding.registerIdempotencyKey },
    body: JSON.stringify({
      company_name: onboarding.companyName,
      tenant_slug: onboarding.tenantSlug,
      owner_email: onboarding.ownerEmail,
      owner_password: onboarding.ownerPassword,
      owner_full_name: onboarding.ownerFullName,
      initial_plan_code: onboarding.initialPlanCode
    })
  });
  assert.equal(repeated.response.status, 202);
  assert.equal(repeated.body.saga_id, onboarding.sagaId);

  const conflicting = await requestJson(`${config.gatewayBaseUrl}/auth/register-company`, {
    method: "POST",
    headers: { "Idempotency-Key": onboarding.registerIdempotencyKey },
    body: JSON.stringify({
      company_name: `${onboarding.companyName} Changed`,
      tenant_slug: onboarding.tenantSlug,
      owner_email: onboarding.ownerEmail,
      owner_password: onboarding.ownerPassword,
      owner_full_name: onboarding.ownerFullName,
      initial_plan_code: onboarding.initialPlanCode
    })
  });
  assert.equal(conflicting.response.status, 409);
  assert.equal(conflicting.body.code, "IDEMPOTENCY_CONFLICT");
});
