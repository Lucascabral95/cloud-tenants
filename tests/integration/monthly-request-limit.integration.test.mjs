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
      INSERT INTO tenant_plan_limits (tenant_id, metric, limit_value, is_unlimited, enabled, updated_at)
      VALUES ($1::uuid, 'monthly_requests', 1, false, true, now())
      ON CONFLICT (tenant_id, metric)
      DO UPDATE SET
        limit_value = EXCLUDED.limit_value,
        is_unlimited = EXCLUDED.is_unlimited,
        enabled = EXCLUDED.enabled,
        updated_at = now()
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
