# Contributing

This repository prioritizes correctness, explicit contracts, tenant isolation, and maintainability over speed. Keep changes focused and validate the slice you touched before opening a pull request.

## Local Setup

```powershell
npm install
make dev-up
make db-migrate
```

Use `make infra-up` when you only need PostgreSQL, Redis, and RabbitMQ.

## Branches And Commits

Recommended branch format:

```text
feat/<action>-<detail>
fix/<action>-<detail>
test/<action>-<detail>
docs/<action>-<detail>
```

Commit messages should be imperative and in English:

```text
feat: add tenant audit filters
fix: refresh access token on expired sessions
test: cover billing idempotency flow
docs: document service architecture
```

## Pull Request Rules

Before opening a PR:

- Keep the diff scoped to one feature, fix, or documentation topic.
- Update contracts when public API behavior changes.
- Update migrations when persisted data shape changes.
- Update docs when architecture, setup, security, or test behavior changes.
- Add or update tests for changed backend behavior.
- Add screenshots or short notes for user-visible frontend changes.

## Validation Commands

Fast local checks:

```powershell
npm run lint --workspaces --if-present
npm run test --workspaces --if-present
make go-test
make contracts-test
```

Full-stack checks:

```powershell
make integration-test
make e2e-test
```

Database checks:

```powershell
make infra-up
make db-migrate
make db-migrate
```

Running migrations twice must be safe and should report already-applied versions.

## Contract Workflow

- REST contracts live under `contracts/openapi`.
- gRPC contracts live under `proto`.
- Event schemas live under `contracts/events`.
- Breaking contract changes must be deliberate and documented.
- Consumer-facing response fields should be additive whenever possible.

## Migration Workflow

- Add SQL migrations under the owning service only.
- Never let one service migrate another service database.
- Use explicit constraints, indexes, checks, and tenant-scoped indexes where needed.
- Keep migrations deterministic and idempotent through the migration runner, not by silently ignoring failed DDL.

## Code Quality Expectations

- No dead code, debug logs, unused imports, or swallowed errors.
- No hardcoded production values.
- No SQL string concatenation with user input.
- No tenant-scoped access without a `tenant_id` filter.
- No direct cross-service database reads.
