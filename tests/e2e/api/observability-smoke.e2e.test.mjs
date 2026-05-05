import assert from "node:assert/strict";
import test from "node:test";
import { runtimeConfig, requestJson } from "../../helpers/runtime.mjs";

test("gateway exposes health and metrics endpoints", async () => {
  const config = runtimeConfig();
  const gatewayOrigin = config.gatewayBaseUrl.replace(/\/api\/v1$/u, "");

  const health = await requestJson(`${gatewayOrigin}/health`, {
    method: "GET"
  });
  assert.equal(health.response.status, 200);

  const metrics = await fetch(`${gatewayOrigin}/metrics`, { method: "GET" });
  assert.equal(metrics.status, 200);
  const metricsBody = await metrics.text();
  assert.ok(metricsBody.includes("cloudtenants_service_info"));
});
