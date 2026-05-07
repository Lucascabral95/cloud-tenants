# Database Migrations Runbook

Each service owns its own migrations under `apps/<service>/migrations`.

## Apply Migrations

```powershell
make infra-up
make db-migrate
```

Per-service examples:

```powershell
make db-migrate-auth
make db-migrate-billing
make db-migrate-usage
make db-migrate-project
make db-migrate-audit
```

## Idempotency Check

Run the same migration command twice:

```powershell
make db-migrate
make db-migrate
```

The second run should report already-applied versions. It must not modify schema or fail due to duplicate objects.

## Adding A Migration

1. Add a new numbered SQL file in the owning service.
2. Keep ownership local to that service database.
3. Add explicit constraints and indexes.
4. Add `tenant_id` indexes for tenant-scoped access paths.
5. Avoid destructive changes unless there is a documented rollout plan.
6. Run the migration twice locally.
7. Add or update integration tests for constraints or query behavior.

## Checksum Failures

If a migration was already applied, do not edit it. Add a new migration instead. A checksum mismatch means the database history no longer matches the repository history.

## Rollback Policy

The current runner is forward-only. Rollback is operational:

- restore from backup in production, or
- add a corrective forward migration, or
- reset local Docker volumes in development.

Never remove production data with an automatic rollback script unless there is an explicit approved incident procedure.
