# Release Runbook

CloudTenants does not currently publish production artifacts from this repository, but releases should follow a production-style checklist.

## Pre-Release

```powershell
npm ci
npm run lint --workspaces --if-present
npm run test --workspaces --if-present
npm run build --workspaces --if-present
make contracts-test
make go-test
make integration-test
make e2e-test
```

## Database

- Review every new migration.
- Confirm migrations apply cleanly to an empty database.
- Confirm migrations are idempotent in the migration runner.
- Confirm no service needs another service database to boot.

## Contracts

- Review OpenAPI changes.
- Review protobuf changes.
- Review event schema changes.
- Confirm consumer compatibility.

## Runtime

- Build Docker images.
- Start the full stack.
- Run smoke tests.
- Confirm Gateway health.
- Confirm login, dashboard, projects, usage, billing, and audit critical paths.

## Rollback

Rollback must account for database compatibility. Prefer backward-compatible migrations so the previous runtime can run against the new schema during rollback.
