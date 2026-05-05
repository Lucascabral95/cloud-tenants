import assert from "node:assert/strict";
import { assertStatus, requestJson, runtimeConfig, uniqueEmail, uniqueSlug, waitFor } from "./runtime.mjs";

export async function registerTenantAndLogin(options = {}) {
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

  await waitFor(
    `tenant onboarding ${tenantSlug}`,
    async () => {
      const onboarding = await requestJson(
        `${config.gatewayBaseUrl}/auth/onboarding-status/${register.body.saga_id}`,
        { method: "GET" }
      );

      assertStatus(onboarding.response, 200);
      const status = onboarding.body?.status;
      if (status === "COMPLETED") {
        return onboarding.body;
      }
      if (status === "FAILED" || status === "COMPENSATED" || status === "COMPENSATION_FAILED") {
        throw new Error(`Onboarding finished with terminal failure status ${status}.`);
      }

      throw new Error(`Onboarding still running with status ${status}.`);
    },
    { timeoutMs: 30_000, intervalMs: 500 }
  );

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
    tenantSlug,
    ownerEmail,
    ownerPassword,
    ownerFullName,
    login,
    register
  };
}
