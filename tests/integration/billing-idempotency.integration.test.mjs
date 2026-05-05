import assert from "node:assert/strict";
import test from "node:test";
import { bearer, requestJson, runtimeConfig, assertStatus } from "../helpers/runtime.mjs";
import { readMany, readOne } from "../helpers/postgres.mjs";
import { ensureActiveSubscription } from "../helpers/billing.mjs";
import { registerTenantAndLogin } from "../helpers/scenarios.mjs";

test("billing upgrade is idempotent for repeated keys and rejects conflicting payloads", async () => {
  const config = runtimeConfig();
  const setup = await registerTenantAndLogin({ slugPrefix: "billing" });
  const token = setup.login.body.access_token;
  const tenantId = setup.login.body.tenant.id;
  const key = `upgrade-${setup.tenantSlug}-idempotent`;
  await ensureActiveSubscription(tenantId, "FREE");

  const firstUpgrade = await requestJson(`${config.gatewayBaseUrl}/billing/upgrade`, {
    method: "POST",
    headers: {
      ...bearer(token),
      "Idempotency-Key": key
    },
    body: JSON.stringify({
      target_plan_code: "PRO"
    })
  });
  assertStatus(firstUpgrade.response, 200);
  assert.equal(firstUpgrade.body.newPlanCode, "PRO");

  const secondUpgrade = await requestJson(`${config.gatewayBaseUrl}/billing/upgrade`, {
    method: "POST",
    headers: {
      ...bearer(token),
      "Idempotency-Key": key
    },
    body: JSON.stringify({
      target_plan_code: "PRO"
    })
  });
  assertStatus(secondUpgrade.response, 200);
  assert.equal(secondUpgrade.body.newPlanCode, "PRO");
  assert.equal(secondUpgrade.body.subscriptionId, firstUpgrade.body.subscriptionId);

  const conflictingUpgrade = await requestJson(`${config.gatewayBaseUrl}/billing/upgrade`, {
    method: "POST",
    headers: {
      ...bearer(token),
      "Idempotency-Key": key
    },
    body: JSON.stringify({
      target_plan_code: "ENTERPRISE"
    })
  });
  assert.equal(conflictingUpgrade.response.status, 409);
  assert.equal(conflictingUpgrade.body.code, "IDEMPOTENCY_CONFLICT");

  const idempotencyRows = await readMany(
    "billing_db",
    "SELECT operation, key, status FROM idempotency_keys WHERE key = $1 ORDER BY updated_at DESC",
    [key]
  );
  assert.ok(idempotencyRows.length >= 1);
  assert.equal(idempotencyRows[0].status, "COMPLETED");

  const subscription = await readOne(
    "billing_db",
    "SELECT plan_code FROM subscriptions WHERE tenant_id = $1::uuid AND status = 'ACTIVE' ORDER BY updated_at DESC LIMIT 1",
    [tenantId]
  );
  assert.ok(subscription);
  assert.equal(subscription.plan_code, "PRO");
});
