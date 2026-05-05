import assert from "node:assert/strict";
import test from "node:test";
import { requestJson, runtimeConfig } from "../../helpers/runtime.mjs";

function assertErrorShape(body) {
  assert.equal(typeof body?.code, "string");
  assert.equal(typeof body?.message, "string");
  assert.equal(typeof body?.correlation_id, "string");
}

test("public error payloads expose a consistent contract", async () => {
  const config = runtimeConfig();

  const invalidLogin = await requestJson(`${config.gatewayBaseUrl}/auth/login`, {
    method: "POST",
    body: JSON.stringify({
      email: "nobody@cloudtenants.test",
      password: "WrongPassword1!",
      tenant_slug: "missing-tenant"
    })
  });
  assert.equal(invalidLogin.response.status, 401);
  assertErrorShape(invalidLogin.body);
  assert.equal(invalidLogin.body.code, "UNAUTHORIZED");
  assert.ok(invalidLogin.response.headers.get("x-correlation-id"));

  const unauthorizedProjects = await requestJson(`${config.gatewayBaseUrl}/projects`, {
    method: "GET"
  });
  assert.equal(unauthorizedProjects.response.status, 401);
  assertErrorShape(unauthorizedProjects.body);
  assert.equal(unauthorizedProjects.body.code, "UNAUTHORIZED");
  assert.ok(unauthorizedProjects.response.headers.get("x-correlation-id"));
});
