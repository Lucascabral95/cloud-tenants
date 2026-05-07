# Testing Strategy

CloudTenants uses layered testing. The goal is not only high coverage, but confidence that service boundaries, tenant isolation, idempotency, and critical distributed flows work under a real runtime.

## Test Layers

- Unit tests: pure domain behavior, validators, mappers, handlers with mocked dependencies.
- Contract tests: OpenAPI, Protobuf, event schemas, and runtime response shape checks.
- Integration tests: real Docker stack, PostgreSQL, Redis, RabbitMQ, service migrations, and real Gateway calls.
- E2E tests: user-level API flows across multiple services.
- Smoke/load checks: lightweight runtime confidence and basic performance guardrails.
- Race checks: scheduled Go race detector for concurrency-sensitive code.

## Commands

```powershell
npm run test --workspaces --if-present
make go-test
make contracts-test
make integration-test
make e2e-test
make smoke-test
```

Full CI-style local run:

```powershell
npm run test:ci-full
```

## Pull Request Pipeline

Every PR should run:

- Static contract validation.
- Go unit tests.
- TypeScript unit tests.
- Docker Compose config validation.
- Go builds.
- TypeScript builds.
- Full-stack integration and API E2E tests.

Scheduled or manual runs add heavier checks:

- Go race detector.
- Smoke/load checks.
- Security scanners when configured.

## What Must Be Tested

Critical areas:

- Auth login, refresh, logout, and invalid credentials.
- Tenant onboarding transactional integrity.
- Tenant isolation across projects, usage, billing, and audit.
- Billing idempotency and conflicting payload rejection.
- Usage counters and quota enforcement.
- Project create/update/archive/restore.
- Audit pagination, filters, facets, and cursor validation.
- Saga uniqueness, retries, and dependent state cleanup.
- Migration idempotency and schema constraints.

## Test Data Rules

- Tests must create their own tenants and users.
- Tests must not depend on execution order.
- Idempotency keys must be unique per test unless duplicate behavior is explicitly under test.
- Shared seeds are allowed only for static catalog data such as plans.
- Clean state by resetting the Docker Compose stack or using unique logical identifiers.

## Anti-Flakiness Rules

- Prefer polling readiness endpoints over fixed sleeps.
- Keep E2E tests serial when they mutate shared tenant counters.
- Avoid wall-clock assumptions unless the test controls the timestamp.
- Assert business outcomes, not incidental log text.
- Capture service logs on CI failure when possible.

## Known Runtime Requirements

Integration and E2E tests require Docker. The runtime stack applies migrations before tests and repeats migrations to verify idempotency.
