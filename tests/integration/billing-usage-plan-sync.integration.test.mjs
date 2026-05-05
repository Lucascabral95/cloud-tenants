import assert from "node:assert/strict";
import test from "node:test";
import { assertStatus, bearer, requestJson, runtimeConfig } from "../helpers/runtime.mjs";
import { readMany } from "../helpers/postgres.mjs";
import { ensureActiveSubscription } from "../helpers/billing.mjs";
import { registerTenantAndLogin } from "../helpers/scenarios.mjs";

function findMetric(metrics, metric) {
  return metrics.find((entry) => entry.metric === metric) ?? null;
}

test("billing upgrade synchronizes usage limits for the tenant plan", async () => {
  const config = runtimeConfig();
  const setup = await registerTenantAndLogin({ slugPrefix: "plan-sync" });
  const token = setup.login.body.access_token;
  const tenantId = setup.login.body.tenant.id;
  await ensureActiveSubscription(tenantId, "FREE");

  const usageBefore = await requestJson(`${config.gatewayBaseUrl}/usage/current`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(usageBefore.response, 200);
  const monthlyBefore = findMetric(usageBefore.body.metrics, "monthly_requests");
  assert.ok(monthlyBefore);
  assert.equal(monthlyBefore.limit, 1000);

  const upgrade = await requestJson(`${config.gatewayBaseUrl}/billing/upgrade`, {
    method: "POST",
    headers: {
      ...bearer(token),
      "Idempotency-Key": `upgrade-${setup.tenantSlug}-sync-001`
    },
    body: JSON.stringify({
      target_plan_code: "PRO"
    })
  });
  assertStatus(upgrade.response, 200);
  assert.equal(upgrade.body.newPlanCode, "PRO");

  const usageAfter = await requestJson(`${config.gatewayBaseUrl}/usage/current`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(usageAfter.response, 200);

  const monthlyAfter = findMetric(usageAfter.body.metrics, "monthly_requests");
  assert.ok(monthlyAfter);
  assert.equal(monthlyAfter.limit, 100000);
  assert.equal(monthlyAfter.is_unlimited, false);

  const projectsAfter = findMetric(usageAfter.body.metrics, "projects");
  assert.ok(projectsAfter);
  assert.equal(projectsAfter.limit, 50);

  const billingSummary = await requestJson(`${config.gatewayBaseUrl}/billing/summary`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(billingSummary.response, 200);
  assert.equal(billingSummary.body.subscription.planCode, "PRO");

  const storedLimits = await readMany(
    "usage_db",
    `
      SELECT metric, limit_value::bigint AS limit_value, is_unlimited
      FROM tenant_plan_limits
      WHERE tenant_id = $1::uuid
      ORDER BY metric ASC
    `,
    [tenantId]
  );
  assert.ok(storedLimits.length >= 3);
  const storedMonthly = storedLimits.find((row) => row.metric === "monthly_requests");
  assert.ok(storedMonthly);
  assert.equal(Number(storedMonthly.limit_value), 100000);
  assert.equal(storedMonthly.is_unlimited, false);
});
