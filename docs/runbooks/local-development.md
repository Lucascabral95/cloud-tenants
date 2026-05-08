# Local Development Runbook

For the fastest start, use the root `README.md`. This runbook focuses on common local operating procedures and recovery steps.

## Start Full Stack

```powershell
make dev-up
```

The web container uses a bind mount and should pick up source changes. Go and NestJS service containers run built images; after changing those services, rebuild and recreate the affected slice.

## Prepare A Demo Runtime

```powershell
make demo-ready
```

This starts Docker Compose, applies every service migration, runs the local doctor, and seeds a reusable tenant through the Gateway.

Seeded login:

```text
Workspace: acme-ops
Email: owner@acme-ops.test
Password: CloudTenants1!
```

The seed writes `.tmp/dev-seed.json` with tenant, owner, project IDs and useful URLs. It does not store the password in that file.

## Start Infrastructure Only

```powershell
make infra-up
```

Use this when you only need PostgreSQL, Redis, RabbitMQ and related infrastructure.

## Stop Stack

```powershell
make dev-down
```

## Reset Local Runtime

```powershell
make dev-reset
```

This removes Docker Compose volumes. Use it only when you intentionally want a clean local state.

## Apply Migrations

```powershell
make db-migrate
```

Run migrations twice when validating migration idempotency:

```powershell
make db-migrate
make db-migrate
```

## Health Checks

- Full local doctor: `make doctor`
- Gateway: `http://localhost:8080/health`
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`
- RabbitMQ management: `http://localhost:15672`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3001`

## Common Recovery

If a Gateway route returns a stale `501` or a route that should exist returns `404`, rebuild and recreate the API slice:

```powershell
make docker-build-api
make dev-recreate-api
```

If a Next.js route handler is missing after frontend changes, recreate the web container:

```powershell
make docker-build-web
make dev-recreate-web
```

If migrations fail because PostgreSQL is not running:

```powershell
make infra-up
make db-migrate
```

If the UI is empty or the demo account is missing:

```powershell
make seed-dev
```

## Development Order

1. Update contracts first.
2. Implement service behavior.
3. Add or update migrations if persistence changes.
4. Add unit tests.
5. Add contract or integration tests for cross-service behavior.
6. Rebuild only the runtime slice you changed.
