# CI Failure Runbook

Use this runbook when GitHub Actions fails on a pull request or on `main`.

## First Triage

1. Identify the failing job name.
2. Confirm whether the same job runs on pull requests and `main`.
3. Read the first real test failure, not only the final process exit code.
4. Check whether the failure is deterministic by rerunning only the failed job once.

## Common Jobs

### Contracts and API shape

Likely causes:

- OpenAPI response no longer matches runtime behavior.
- Protobuf change introduced a breaking change.
- Event schema example is invalid.

Local commands:

```powershell
make contracts-test
npm run contracts:openapi:validate
npm run contracts:events:validate
```

### Go unit tests

Likely causes:

- Handler behavior changed without updating tests.
- Repository or service dependency interface changed.
- Race-sensitive code depends on map iteration or timing.

Local command:

```powershell
make go-test
```

### TypeScript unit tests

Likely causes:

- NestJS provider wiring changed.
- Next.js page uses client hooks outside a Suspense boundary.
- Lint/type errors in a workspace.

Local commands:

```powershell
npm run lint --workspaces --if-present
npm run test --workspaces --if-present
npm run build --workspaces --if-present
```

### Full-stack integration and E2E

Likely causes:

- Gateway route missing or stale in Docker image.
- Migration not applied or not idempotent.
- Service readiness failed.
- Test data conflict or idempotency key conflict.
- Quota/usage state changed by another test.

Local commands:

```powershell
make dev-reset
make integration-test
make e2e-test
```

## Docker Runtime Checks

```powershell
docker compose -f deploy/compose/docker-compose.yml ps
docker compose -f deploy/compose/docker-compose.yml logs gateway
docker compose -f deploy/compose/docker-compose.yml logs auth-service
docker compose -f deploy/compose/docker-compose.yml logs project-service
docker compose -f deploy/compose/docker-compose.yml logs usage-service
docker compose -f deploy/compose/docker-compose.yml logs audit-service
```

## Main Branch Failures

A failure on `main` after a PR merge means the PR did not run the same required check, or the test is order/environment sensitive. The fix is to make the PR job equivalent to the `main` job and make that job required before merge.
