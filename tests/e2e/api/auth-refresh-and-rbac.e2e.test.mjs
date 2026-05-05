import assert from "node:assert/strict";
import test from "node:test";
import { bearer, requestJson, runtimeConfig, assertStatus } from "../../helpers/runtime.mjs";
import { registerTenantAndLogin } from "../../helpers/scenarios.mjs";

test("auth register/login/refresh/logout lifecycle works through gateway", async () => {
  const config = runtimeConfig();
  const setup = await registerTenantAndLogin({
    slugPrefix: "e2e",
    emailPrefix: "e2e",
    ownerFullName: "E2E Owner"
  });
  const tenantSlug = setup.tenantSlug;
  const ownerEmail = setup.ownerEmail;
  const login = setup.login;

  const me = await requestJson(`${config.gatewayBaseUrl}/me`, {
    method: "GET",
    headers: bearer(login.body.access_token)
  });
  assertStatus(me.response, 200);
  assert.equal(me.body.user.email, ownerEmail);
  assert.equal(me.body.tenant.slug, tenantSlug);

  const refresh = await requestJson(`${config.gatewayBaseUrl}/auth/refresh`, {
    method: "POST",
    body: JSON.stringify({
      refresh_token: login.body.refresh_token
    })
  });
  assertStatus(refresh.response, 200);
  assert.ok(refresh.body.access_token);
  assert.ok(refresh.body.refresh_token);
  assert.notEqual(refresh.body.refresh_token, login.body.refresh_token);

  const logout = await requestJson(`${config.gatewayBaseUrl}/auth/logout`, {
    method: "POST",
    body: JSON.stringify({
      refresh_token: refresh.body.refresh_token
    })
  });
  assert.equal(logout.response.status, 204);

  const refreshAfterLogout = await requestJson(`${config.gatewayBaseUrl}/auth/refresh`, {
    method: "POST",
    body: JSON.stringify({
      refresh_token: refresh.body.refresh_token
    })
  });
  assert.equal(refreshAfterLogout.response.status, 401);
});

test("audit endpoints require authenticated owner/admin/read-only identity", async () => {
  const config = runtimeConfig();
  const unauthenticated = await requestJson(`${config.gatewayBaseUrl}/audit/logs?page_size=5`, {
    method: "GET"
  });
  assert.equal(unauthenticated.response.status, 401);
});
