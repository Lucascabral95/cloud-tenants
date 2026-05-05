import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { execute, readMany, readOne } from "../helpers/postgres.mjs";

test("saga schema enforces idempotency uniqueness and cascades dependent records", async () => {
  const sagaType = "TENANT_ONBOARDING";
  const idempotencyKey = `itest-${randomUUID()}`;
  const correlationId = `corr-${randomUUID()}`;

  const inserted = await execute(
    "orchestrator_db",
    `
      INSERT INTO saga_instances (
        saga_type, aggregate_type, aggregate_id, status, idempotency_key, correlation_id, context, started_at
      )
      VALUES ($1, 'TENANT', NULL, 'RUNNING', $2, $3, '{}'::jsonb, now())
      RETURNING id::text AS id
    `,
    [sagaType, idempotencyKey, correlationId]
  );
  assert.equal(inserted.rowCount, 1);
  const sagaId = inserted.rows[0].id;
  assert.ok(sagaId);

  await execute(
    "orchestrator_db",
    `
      INSERT INTO saga_steps (saga_instance_id, name, sequence_no, status, attempts, request_payload)
      VALUES ($1::uuid, 'CREATE_TENANT', 1, 'PENDING', 0, '{}'::jsonb),
             ($1::uuid, 'CREATE_OWNER_USER', 2, 'PENDING', 0, '{}'::jsonb)
    `,
    [sagaId]
  );

  await execute(
    "orchestrator_db",
    `
      INSERT INTO saga_events (saga_instance_id, event_type, payload)
      VALUES ($1::uuid, 'SAGA_STARTED', '{"source":"integration-test"}'::jsonb)
    `,
    [sagaId]
  );

  const storedSteps = await readMany(
    "orchestrator_db",
    "SELECT name FROM saga_steps WHERE saga_instance_id = $1::uuid ORDER BY sequence_no ASC",
    [sagaId]
  );
  assert.equal(storedSteps.length, 2);
  assert.deepEqual(storedSteps.map((item) => item.name), ["CREATE_TENANT", "CREATE_OWNER_USER"]);

  let duplicateError = null;
  try {
    await execute(
      "orchestrator_db",
      `
        INSERT INTO saga_instances (saga_type, aggregate_type, status, idempotency_key, correlation_id, context, started_at)
        VALUES ($1, 'TENANT', 'RUNNING', $2, $3, '{}'::jsonb, now())
      `,
      [sagaType, idempotencyKey, correlationId]
    );
  } catch (error) {
    duplicateError = error;
  }
  assert.ok(duplicateError);
  assert.equal(duplicateError.code, "23505");

  await execute("orchestrator_db", "DELETE FROM saga_instances WHERE id = $1::uuid", [sagaId]);

  const remainingStep = await readOne(
    "orchestrator_db",
    "SELECT id::text AS id FROM saga_steps WHERE saga_instance_id = $1::uuid LIMIT 1",
    [sagaId]
  );
  assert.equal(remainingStep, null);

  const remainingEvent = await readOne(
    "orchestrator_db",
    "SELECT id::text AS id FROM saga_events WHERE saga_instance_id = $1::uuid LIMIT 1",
    [sagaId]
  );
  assert.equal(remainingEvent, null);
});
