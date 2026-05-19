import assert from "node:assert/strict";
import {
  assertStatus,
  requestJson,
  runtimeConfig,
  sleep,
  uniqueEmail,
  uniqueSlug,
  waitFor
} from "./runtime.mjs";

export async function registerTenantAndLogin(options = {}) {
  const onboarding = await startTenantOnboarding(options);
  await waitForOnboardingStatus(onboarding.sagaId, {
    acceptedStatuses: ["COMPLETED"],
    rejectedStatuses: ["FAILED", "COMPENSATED", "COMPENSATION_FAILED"],
    label: `tenant onboarding ${onboarding.tenantSlug}`
  });

  const config = runtimeConfig();
  const { tenantSlug, ownerEmail, ownerPassword } = onboarding;

  const login = await waitFor(
    `login readiness for ${tenantSlug}`,
    async () => {
      const loginAttempt = await requestJson(`${config.gatewayBaseUrl}/auth/login`, {
        method: "POST",
        body: JSON.stringify({
          email: ownerEmail,
          password: ownerPassword,
          tenant_slug: tenantSlug
        })
      });

      if (loginAttempt.response.status !== 200) {
        throw new Error(`Login returned ${loginAttempt.response.status}`);
      }
      return loginAttempt;
    },
    { timeoutMs: 30_000, intervalMs: 500 }
  );

  assert.equal(typeof login.body?.access_token, "string");
  assert.equal(typeof login.body?.refresh_token, "string");
  assert.equal(login.body?.user?.email, ownerEmail);
  assert.equal(login.body?.tenant?.slug, tenantSlug);

  return {
    ...onboarding,
    login
  };
}

export async function startTenantOnboarding(options = {}) {
  const config = runtimeConfig();
  const tenantSlug = options.tenantSlug ?? uniqueSlug(options.slugPrefix ?? "tenant");
  const ownerEmail = options.ownerEmail ?? uniqueEmail(options.emailPrefix ?? "owner");
  const ownerPassword = options.ownerPassword ?? "CloudTenants1!";
  const ownerFullName = options.ownerFullName ?? "Test Owner";
  const companyName = options.companyName ?? `Test ${tenantSlug}`;
  const initialPlanCode = options.initialPlanCode ?? "FREE";
  const registerIdempotencyKey = options.registerIdempotencyKey ?? `register-${tenantSlug}`;

  const register = await requestJson(`${config.gatewayBaseUrl}/auth/register-company`, {
    method: "POST",
    headers: { "Idempotency-Key": registerIdempotencyKey },
    body: JSON.stringify({
      company_name: companyName,
      tenant_slug: tenantSlug,
      owner_email: ownerEmail,
      owner_password: ownerPassword,
      owner_full_name: ownerFullName,
      initial_plan_code: initialPlanCode
    })
  });
  assertStatus(register.response, 202);
  assert.equal(typeof register.body?.saga_id, "string");

  return {
    sagaId: register.body.saga_id,
    tenantSlug,
    ownerEmail,
    ownerPassword,
    ownerFullName,
    companyName,
    initialPlanCode,
    registerIdempotencyKey,
    register
  };
}

export async function waitForOnboardingStatus(sagaId, options = {}) {
  const config = runtimeConfig();
  const acceptedStatuses = options.acceptedStatuses ?? ["COMPLETED"];
  const rejectedStatuses = options.rejectedStatuses ?? [];
  const timeoutMs = options.timeoutMs ?? 30_000;
  const intervalMs = options.intervalMs ?? 500;
  const startedAt = Date.now();
  let lastStatus = null;

  while (Date.now() - startedAt < timeoutMs) {
    const onboarding = await requestJson(
      `${config.gatewayBaseUrl}/auth/onboarding-status/${sagaId}`,
      { method: "GET" }
    );

    assertStatus(onboarding.response, 200);
    const status = onboarding.body?.status;
    lastStatus = status;
    if (acceptedStatuses.includes(status)) {
      return onboarding.body;
    }
    if (rejectedStatuses.includes(status)) {
      throw new Error(`Onboarding finished with rejected status ${status}.`);
    }

    await sleep(intervalMs);
  }

  const label = options.label ?? `onboarding status ${sagaId}`;
  throw new Error(`Timed out waiting for ${label}. Last status: ${lastStatus ?? "unknown"}`);
}
