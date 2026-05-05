import assert from "node:assert/strict";
import test from "node:test";
import { bearer, requestJson, runtimeConfig, assertStatus } from "../helpers/runtime.mjs";
import { readMany, readOne } from "../helpers/postgres.mjs";
import { ensureActiveSubscription } from "../helpers/billing.mjs";
import { registerTenantAndLogin } from "../helpers/scenarios.mjs";

test("full-stack integration persists auth, project, usage, billing and audit data", async () => {
  const config = runtimeConfig();
  const setup = await registerTenantAndLogin({
    slugPrefix: "itest",
    ownerFullName: "Integration Owner"
  });
  const token = setup.login.body.access_token;
  const tenantId = setup.login.body.tenant.id;
  const userId = setup.login.body.user.id;
  const tenantSlug = setup.tenantSlug;
  const ownerEmail = setup.ownerEmail;

  const authTenant = await readOne(
    "auth_db",
    "SELECT id, slug, name FROM tenant_workspaces WHERE id = $1 AND slug = $2",
    [tenantId, tenantSlug]
  );
  assert.ok(authTenant);

  const authUser = await readOne("auth_db", "SELECT id, email FROM users WHERE id = $1 AND email = $2", [userId, ownerEmail]);
  assert.ok(authUser);

  const memberships = await readMany(
    "auth_db",
    "SELECT role FROM tenant_memberships WHERE tenant_id = $1 AND user_id = $2 AND status = 'ACTIVE'",
    [tenantId, userId]
  );
  assert.equal(memberships.length, 1);

  const createdProject = await requestJson(`${config.gatewayBaseUrl}/projects`, {
    method: "POST",
    headers: {
      ...bearer(token),
      "Idempotency-Key": `project-${tenantSlug}`
    },
    body: JSON.stringify({
      name: "Integration Project",
      description: "Created from integration test",
      priority: "HIGH",
      labels: ["integration", "backend"]
    })
  });
  assertStatus(createdProject.response, 201);
  assert.ok(createdProject.body.id);
  const projectId = createdProject.body.id;

  const projectRow = await readOne(
    "project_db",
    "SELECT id::text AS id, tenant_id::text AS tenant_id, name FROM projects WHERE id = $1::uuid AND tenant_id = $2::uuid",
    [projectId, tenantId]
  );
  assert.ok(projectRow);
  assert.equal(projectRow.name, "Integration Project");

  const usage = await requestJson(`${config.gatewayBaseUrl}/usage/current`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(usage.response, 200);
  assert.equal(usage.body.tenant_id, tenantId);
  assert.ok(Array.isArray(usage.body.metrics));

  const usageCounter = await readOne(
    "usage_db",
    "SELECT value FROM tenant_usage_counters WHERE tenant_id = $1::uuid AND metric = 'monthly_requests' ORDER BY updated_at DESC LIMIT 1",
    [tenantId]
  );
  assert.ok(usageCounter);
  assert.ok(Number(usageCounter.value) > 0);

  const auditLogs = await requestJson(`${config.gatewayBaseUrl}/audit/logs?page_size=25&action=PROJECT_CREATED`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(auditLogs.response, 200);
  assert.ok(Array.isArray(auditLogs.body.items));
  assert.ok(auditLogs.body.items.some((item) => item.entity_id === projectId));

  const auditRow = await readOne(
    "audit_db",
    "SELECT action, entity_id FROM audit_logs WHERE tenant_id = $1::uuid AND entity_id = $2 ORDER BY created_at DESC LIMIT 1",
    [tenantId, projectId]
  );
  assert.ok(auditRow);
  assert.equal(auditRow.action, "PROJECT_CREATED");

  const billingBefore = await requestJson(`${config.gatewayBaseUrl}/billing/summary`, {
    method: "GET",
    headers: bearer(token)
  });
  if (!billingBefore.body?.subscription) {
    await ensureActiveSubscription(tenantId, "FREE");
  }

  const billingBeforeWithSubscription = await requestJson(`${config.gatewayBaseUrl}/billing/summary`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(billingBeforeWithSubscription.response, 200);
  assert.equal(billingBeforeWithSubscription.body.subscription.planCode, "FREE");

  const upgrade = await requestJson(`${config.gatewayBaseUrl}/billing/upgrade`, {
    method: "POST",
    headers: {
      ...bearer(token),
      "Idempotency-Key": `upgrade-${tenantSlug}-001`
    },
    body: JSON.stringify({
      target_plan_code: "PRO"
    })
  });
  assertStatus(upgrade.response, 200);
  assert.equal(upgrade.body.newPlanCode, "PRO");

  const billingAfter = await requestJson(`${config.gatewayBaseUrl}/billing/summary`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(billingAfter.response, 200);
  assert.equal(billingAfter.body.subscription.planCode, "PRO");

  const billingSub = await readOne(
    "billing_db",
    "SELECT plan_code FROM subscriptions WHERE tenant_id = $1::uuid AND status = 'ACTIVE' ORDER BY updated_at DESC LIMIT 1",
    [tenantId]
  );
  assert.ok(billingSub);
  assert.equal(billingSub.plan_code, "PRO");
});
