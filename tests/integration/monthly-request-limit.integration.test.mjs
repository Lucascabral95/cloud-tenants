import assert from "node:assert/strict";
import test from "node:test";
import { bearer, requestJson, runtimeConfig, assertStatus } from "../helpers/runtime.mjs";
import { execute } from "../helpers/postgres.mjs";
import { registerTenantAndLogin } from "../helpers/scenarios.mjs";

test("gateway returns 429 when monthly request quota is exhausted", async () => {
  const config = runtimeConfig();
  const setup = await registerTenantAndLogin({ slugPrefix: "quota" });
  const tenantId = setup.login.body.tenant.id;
  const token = setup.login.body.access_token;
  const period = new Date().toISOString().slice(0, 7);

  await execute(
    "usage_db",
    `
      UPDATE tenant_plan_limits
      SET limit_value = 1, is_unlimited = false, enabled = true, updated_at = now()
      WHERE tenant_id = $1::uuid
        AND metric = 'monthly_requests'
    `,
    [tenantId]
  );

  await execute(
    "usage_db",
    `
      INSERT INTO tenant_usage_counters (tenant_id, metric, period, value, updated_at)
      VALUES ($1::uuid, 'monthly_requests', $2, 0, now())
      ON CONFLICT (tenant_id, metric, period)
      DO UPDATE SET value = 0, updated_at = now()
    `,
    [tenantId, period]
  );

  const firstCall = await requestJson(`${config.gatewayBaseUrl}/projects`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(firstCall.response, 200);

  const secondCall = await requestJson(`${config.gatewayBaseUrl}/projects`, {
    method: "GET",
    headers: bearer(token)
  });
  assert.equal(secondCall.response.status, 429);
  assert.equal(secondCall.body.code, "MONTHLY_REQUEST_LIMIT_EXCEEDED");
});
