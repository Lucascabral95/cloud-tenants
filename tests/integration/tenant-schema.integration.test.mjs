import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { execute, readOne } from "../helpers/postgres.mjs";

test("tenant schema enforces unique slug and referential integrity", async () => {
  const tenantId = randomUUID();
  const duplicateTenantId = randomUUID();
  const slug = `tenant-${randomUUID().slice(0, 8)}`;

  await execute(
    "tenant_db",
    `
      INSERT INTO tenants (id, name, slug, status)
      VALUES ($1::uuid, $2, $3, 'ACTIVE')
    `,
    [tenantId, "Tenant Integration", slug]
  );

  await execute(
    "tenant_db",
    `
      INSERT INTO tenant_settings (tenant_id, settings)
      VALUES ($1::uuid, '{"timezone":"UTC"}'::jsonb)
    `,
    [tenantId]
  );

  await execute(
    "tenant_db",
    `
      INSERT INTO tenant_status_history (id, tenant_id, previous_status, new_status, reason)
      VALUES ($1::uuid, $2::uuid, 'ONBOARDING', 'ACTIVE', 'integration-test')
    `,
    [randomUUID(), tenantId]
  );

  let duplicateSlugError = null;
  try {
    await execute(
      "tenant_db",
      `
        INSERT INTO tenants (id, name, slug, status)
        VALUES ($1::uuid, 'Tenant Duplicate', $2, 'ACTIVE')
      `,
      [duplicateTenantId, slug]
    );
  } catch (error) {
    duplicateSlugError = error;
  }
  assert.ok(duplicateSlugError);
  assert.equal(duplicateSlugError.code, "23505");

  let deleteParentError = null;
  try {
    await execute("tenant_db", "DELETE FROM tenants WHERE id = $1::uuid", [tenantId]);
  } catch (error) {
    deleteParentError = error;
  }
  assert.ok(deleteParentError);
  assert.equal(deleteParentError.code, "23503");

  await execute("tenant_db", "DELETE FROM tenant_status_history WHERE tenant_id = $1::uuid", [tenantId]);
  await execute("tenant_db", "DELETE FROM tenant_settings WHERE tenant_id = $1::uuid", [tenantId]);
  await execute("tenant_db", "DELETE FROM tenants WHERE id = $1::uuid", [tenantId]);

  const removed = await readOne("tenant_db", "SELECT id::text AS id FROM tenants WHERE id = $1::uuid", [tenantId]);
  assert.equal(removed, null);
});
