import assert from "node:assert/strict";
import test from "node:test";
import { bearer, requestJson, runtimeConfig, assertStatus } from "../helpers/runtime.mjs";
import { readOne } from "../helpers/postgres.mjs";
import { registerTenantAndLogin } from "../helpers/scenarios.mjs";

test("correlation id propagates from gateway to usage and audit records", async () => {
  const config = runtimeConfig();
  const setup = await registerTenantAndLogin({ slugPrefix: "corr" });
  const token = setup.login.body.access_token;
  const tenantId = setup.login.body.tenant.id;

  const createProject = await requestJson(`${config.gatewayBaseUrl}/projects`, {
    method: "POST",
    headers: {
      ...bearer(token),
      "Idempotency-Key": `project-${setup.tenantSlug}-corr`
    },
    body: JSON.stringify({
      name: "Correlation test project",
      description: "Checks cross-service traceability"
    })
  });
  assertStatus(createProject.response, 201);
  const projectId = createProject.body.id;
  const correlationId = createProject.response.headers.get("x-correlation-id");
  assert.ok(correlationId);

  const usageEvent = await readOne(
    "usage_db",
    `
      SELECT source_id::text AS source_id
      FROM usage_events
      WHERE tenant_id = $1::uuid
        AND metric = 'monthly_requests'
        AND source = 'POST /api/v1/projects'
      ORDER BY occurred_at DESC
      LIMIT 1
    `,
    [tenantId]
  );
  assert.ok(usageEvent);
  assert.equal(usageEvent.source_id.replaceAll("-", ""), correlationId.replaceAll("-", ""));

  const auditLog = await readOne(
    "audit_db",
    `
      SELECT correlation_id
      FROM audit_logs
      WHERE tenant_id = $1::uuid
        AND action = 'PROJECT_CREATED'
        AND entity_id = $2
      ORDER BY created_at DESC
      LIMIT 1
    `,
    [tenantId, projectId]
  );
  assert.ok(auditLog);
  assert.equal(auditLog.correlation_id, correlationId);
});
