import assert from "node:assert/strict";
import test from "node:test";
import { requestJson, runtimeConfig, uniqueEmail, uniqueSlug, assertStatus } from "../helpers/runtime.mjs";
import { readOne } from "../helpers/postgres.mjs";
import { waitForOnboardingStatus } from "../helpers/scenarios.mjs";

test("register-company keeps transactional integrity when owner email exists with mismatched credentials", async () => {
  const config = runtimeConfig();
  const sharedEmail = uniqueEmail("tx-owner");
  const firstSlug = uniqueSlug("tx-a");
  const secondSlug = uniqueSlug("tx-b");

  const firstRegister = await requestJson(`${config.gatewayBaseUrl}/auth/register-company`, {
    method: "POST",
    headers: { "Idempotency-Key": `register-${firstSlug}` },
    body: JSON.stringify({
      company_name: `Company ${firstSlug}`,
      tenant_slug: firstSlug,
      owner_email: sharedEmail,
      owner_password: "CloudTenants1!",
      owner_full_name: "Transactional Owner",
      initial_plan_code: "FREE"
    })
  });
  assertStatus(firstRegister.response, 202);
  await waitForOnboardingStatus(firstRegister.body.saga_id, {
    acceptedStatuses: ["COMPLETED"],
    rejectedStatuses: ["FAILED", "COMPENSATED", "COMPENSATION_FAILED"],
    label: `first transactional onboarding ${firstSlug}`
  });

  const secondRegister = await requestJson(`${config.gatewayBaseUrl}/auth/register-company`, {
    method: "POST",
    headers: { "Idempotency-Key": `register-${secondSlug}` },
    body: JSON.stringify({
      company_name: `Company ${secondSlug}`,
      tenant_slug: secondSlug,
      owner_email: sharedEmail,
      owner_password: "DifferentPassword1!",
      owner_full_name: "Transactional Owner",
      initial_plan_code: "FREE"
    })
  });
  assertStatus(secondRegister.response, 202);
  await waitForOnboardingStatus(secondRegister.body.saga_id, {
    acceptedStatuses: ["COMPENSATED"],
    rejectedStatuses: ["COMPLETED", "COMPENSATION_FAILED"],
    label: `compensated transactional onboarding ${secondSlug}`
  });

  const rolledBackTenant = await readOne(
    "auth_db",
    "SELECT id::text AS id FROM tenant_workspaces WHERE slug = $1 LIMIT 1",
    [secondSlug]
  );
  assert.equal(rolledBackTenant, null);

  const committedTenant = await readOne(
    "auth_db",
    "SELECT id::text AS id FROM tenant_workspaces WHERE slug = $1 LIMIT 1",
    [firstSlug]
  );
  assert.ok(committedTenant);
});
