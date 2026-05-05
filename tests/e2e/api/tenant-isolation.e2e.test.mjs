import assert from "node:assert/strict";
import test from "node:test";
import { bearer, requestJson, runtimeConfig, assertStatus } from "../../helpers/runtime.mjs";
import { registerTenantAndLogin } from "../../helpers/scenarios.mjs";

test("project routes enforce tenant isolation", async () => {
  const config = runtimeConfig();
  const tenantA = await registerTenantAndLogin({ slugPrefix: "isolation-a" });
  const tenantB = await registerTenantAndLogin({ slugPrefix: "isolation-b" });

  const createProject = await requestJson(`${config.gatewayBaseUrl}/projects`, {
    method: "POST",
    headers: {
      ...bearer(tenantA.login.body.access_token),
      "Idempotency-Key": `project-${tenantA.tenantSlug}-001`
    },
    body: JSON.stringify({
      name: "Isolation project",
      description: "tenant A project"
    })
  });
  assertStatus(createProject.response, 201);
  const projectId = createProject.body.id;

  const sameTenantRead = await requestJson(`${config.gatewayBaseUrl}/projects/${projectId}`, {
    method: "GET",
    headers: bearer(tenantA.login.body.access_token)
  });
  assertStatus(sameTenantRead.response, 200);

  const crossTenantRead = await requestJson(`${config.gatewayBaseUrl}/projects/${projectId}`, {
    method: "GET",
    headers: bearer(tenantB.login.body.access_token)
  });
  assert.equal(crossTenantRead.response.status, 404);
  assert.equal(crossTenantRead.body.code, "NOT_FOUND");
});
