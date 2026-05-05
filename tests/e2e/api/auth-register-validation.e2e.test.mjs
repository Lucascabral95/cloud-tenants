import assert from "node:assert/strict";
import test from "node:test";
import { requestJson, runtimeConfig, uniqueEmail, uniqueSlug } from "../../helpers/runtime.mjs";

test("register-company returns business errors for duplicate slug and credential mismatch", async () => {
  const config = runtimeConfig();
  const slug = uniqueSlug("dup");
  const sharedEmail = uniqueEmail("dup-owner");

  const first = await requestJson(`${config.gatewayBaseUrl}/auth/register-company`, {
    method: "POST",
    headers: { "Idempotency-Key": `register-${slug}-1` },
    body: JSON.stringify({
      company_name: "Duplicate Slug Co",
      tenant_slug: slug,
      owner_email: sharedEmail,
      owner_password: "CloudTenants1!",
      owner_full_name: "Owner Duplicate",
      initial_plan_code: "FREE"
    })
  });
  assert.equal(first.response.status, 202);

  const duplicateSlug = await requestJson(`${config.gatewayBaseUrl}/auth/register-company`, {
    method: "POST",
    headers: { "Idempotency-Key": `register-${slug}-2` },
    body: JSON.stringify({
      company_name: "Duplicate Slug Co 2",
      tenant_slug: slug,
      owner_email: uniqueEmail("another-owner"),
      owner_password: "CloudTenants1!",
      owner_full_name: "Another Owner",
      initial_plan_code: "FREE"
    })
  });
  assert.equal(duplicateSlug.response.status, 409);
  assert.equal(duplicateSlug.body.code, "TENANT_SLUG_ALREADY_EXISTS");

  const credentialMismatch = await requestJson(`${config.gatewayBaseUrl}/auth/register-company`, {
    method: "POST",
    headers: { "Idempotency-Key": `register-${slug}-3` },
    body: JSON.stringify({
      company_name: "Credential Mismatch Co",
      tenant_slug: uniqueSlug("mismatch"),
      owner_email: sharedEmail,
      owner_password: "DifferentPassword1!",
      owner_full_name: "Owner Duplicate",
      initial_plan_code: "FREE"
    })
  });
  assert.equal(credentialMismatch.response.status, 409);
  assert.equal(credentialMismatch.body.code, "OWNER_CREDENTIALS_MISMATCH");
});
