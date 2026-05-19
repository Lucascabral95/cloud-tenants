import assert from "node:assert/strict";
import test from "node:test";
import { requestJson, runtimeConfig, uniqueEmail, uniqueSlug, assertStatus } from "../helpers/runtime.mjs";
import { readOne } from "../helpers/postgres.mjs";
import { waitForOnboardingStatus } from "../helpers/scenarios.mjs";

test("register-company rejects mismatched owner credentials without creating partial tenant state", async () => {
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
  assertStatus(secondRegister.response, 409);
  assert.equal(secondRegister.body?.code, "OWNER_CREDENTIALS_MISMATCH");

  const rejectedTenant = await readOne(
    "auth_db",
    "SELECT id::text AS id FROM tenant_workspaces WHERE slug = $1 LIMIT 1",
    [secondSlug]
  );
  assert.equal(rejectedTenant, null);

  const committedTenant = await readOne(
    "auth_db",
    "SELECT id::text AS id FROM tenant_workspaces WHERE slug = $1 LIMIT 1",
    [firstSlug]
  );
  assert.ok(committedTenant);
});
