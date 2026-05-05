import assert from "node:assert/strict";
import test from "node:test";
import { bearer, requestJson, runtimeConfig, assertStatus } from "../../helpers/runtime.mjs";
import { registerTenantAndLogin } from "../../helpers/scenarios.mjs";

test("audit facets enforce auth and return facet values for authorized tenants", async () => {
  const config = runtimeConfig();

  const unauthenticated = await requestJson(`${config.gatewayBaseUrl}/audit/facets`, {
    method: "GET"
  });
  assert.equal(unauthenticated.response.status, 401);

  const setup = await registerTenantAndLogin({ slugPrefix: "facets" });
  const token = setup.login.body.access_token;

  const facets = await requestJson(`${config.gatewayBaseUrl}/audit/facets`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(facets.response, 200);
  assert.ok(Array.isArray(facets.body.actions));
  assert.ok(Array.isArray(facets.body.entity_types));
  assert.ok(Array.isArray(facets.body.ingestion_sources));

  const unsupportedParam = await requestJson(`${config.gatewayBaseUrl}/audit/facets?page_size=10`, {
    method: "GET",
    headers: bearer(token)
  });
  assert.equal(unsupportedParam.response.status, 400);
  assert.equal(unsupportedParam.body.code, "VALIDATION_ERROR");
});
