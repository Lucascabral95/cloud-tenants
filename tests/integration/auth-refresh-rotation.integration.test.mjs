import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { requestJson, runtimeConfig, assertStatus } from "../helpers/runtime.mjs";
import { readOne } from "../helpers/postgres.mjs";
import { registerTenantAndLogin } from "../helpers/scenarios.mjs";

function tokenHash(token) {
  return createHash("sha256").update(token).digest("hex");
}

test("refresh rotates session tokens and logout revokes the active session", async () => {
  const config = runtimeConfig();
  const setup = await registerTenantAndLogin({ slugPrefix: "refresh" });
  const tenantId = setup.login.body.tenant.id;
  const userId = setup.login.body.user.id;
  const initialRefreshToken = setup.login.body.refresh_token;

  const sessionBeforeRefresh = await readOne(
    "auth_db",
    "SELECT status, revoke_reason FROM refresh_sessions WHERE tenant_id = $1::uuid AND user_id = $2::uuid AND token_hash = $3",
    [tenantId, userId, tokenHash(initialRefreshToken)]
  );
  assert.ok(sessionBeforeRefresh);
  assert.equal(sessionBeforeRefresh.status, "ACTIVE");

  const refresh = await requestJson(`${config.gatewayBaseUrl}/auth/refresh`, {
    method: "POST",
    body: JSON.stringify({
      refresh_token: initialRefreshToken
    })
  });
  assertStatus(refresh.response, 200);
  assert.ok(refresh.body.access_token);
  assert.ok(refresh.body.refresh_token);
  assert.notEqual(refresh.body.refresh_token, initialRefreshToken);

  const oldSession = await readOne(
    "auth_db",
    "SELECT status, revoke_reason FROM refresh_sessions WHERE tenant_id = $1::uuid AND user_id = $2::uuid AND token_hash = $3",
    [tenantId, userId, tokenHash(initialRefreshToken)]
  );
  assert.ok(oldSession);
  assert.equal(oldSession.status, "REVOKED");
  assert.equal(oldSession.revoke_reason, "ROTATED");

  const rotatedSession = await readOne(
    "auth_db",
    "SELECT status FROM refresh_sessions WHERE tenant_id = $1::uuid AND user_id = $2::uuid AND token_hash = $3",
    [tenantId, userId, tokenHash(refresh.body.refresh_token)]
  );
  assert.ok(rotatedSession);
  assert.equal(rotatedSession.status, "ACTIVE");

  const logout = await requestJson(`${config.gatewayBaseUrl}/auth/logout`, {
    method: "POST",
    body: JSON.stringify({
      refresh_token: refresh.body.refresh_token
    })
  });
  assert.equal(logout.response.status, 204);

  const revokedSession = await readOne(
    "auth_db",
    "SELECT status, revoke_reason FROM refresh_sessions WHERE tenant_id = $1::uuid AND user_id = $2::uuid AND token_hash = $3",
    [tenantId, userId, tokenHash(refresh.body.refresh_token)]
  );
  assert.ok(revokedSession);
  assert.equal(revokedSession.status, "REVOKED");
  assert.equal(revokedSession.revoke_reason, "LOGOUT");
});
