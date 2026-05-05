import assert from "node:assert/strict";
import test from "node:test";
import { bearer, requestJson, runtimeConfig, assertStatus, waitFor } from "../helpers/runtime.mjs";
import { readOne } from "../helpers/postgres.mjs";
import { registerTenantAndLogin } from "../helpers/scenarios.mjs";

async function readMonthlyRequestsValue(tenantId) {
  const row = await readOne(
    "usage_db",
    "SELECT value FROM tenant_usage_counters WHERE tenant_id = $1::uuid AND metric = 'monthly_requests' ORDER BY updated_at DESC LIMIT 1",
    [tenantId]
  );
  return row ? Number(row.value) : 0;
}

test("monthly requests counter increases once per public route call and excludes usage/current", async () => {
  const config = runtimeConfig();
  const setup = await registerTenantAndLogin({ slugPrefix: "usage" });
  const token = setup.login.body.access_token;
  const tenantId = setup.login.body.tenant.id;

  const before = await readMonthlyRequestsValue(tenantId);

  const listProjects = await requestJson(`${config.gatewayBaseUrl}/projects`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(listProjects.response, 200);

  const afterProjects = await waitFor(
    "monthly_requests increment after /projects",
    async () => {
      const value = await readMonthlyRequestsValue(tenantId);
      if (value < before + 1) {
        throw new Error(`Expected at least ${before + 1}, got ${value}`);
      }
      return value;
    },
    { timeoutMs: 10_000, intervalMs: 300 }
  );
  assert.equal(afterProjects, before + 1);

  const usageCurrent = await requestJson(`${config.gatewayBaseUrl}/usage/current`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(usageCurrent.response, 200);

  const afterUsageCurrent = await readMonthlyRequestsValue(tenantId);
  assert.equal(afterUsageCurrent, afterProjects);
});
