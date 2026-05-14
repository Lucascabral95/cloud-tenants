# CloudTenants Documentation

This directory contains architecture, operations, and decision records for CloudTenants.

## Start Here

- Root architecture summary: `../ARCHITECTURE.md`
- Security policy: `../SECURITY.md`
- Testing strategy: `../TESTING.md`
- Contribution workflow: `../CONTRIBUTING.md`

## Architecture

- `architecture/overview.md`: detailed architecture overview.
- `architecture/service-catalog.md`: service ownership, protocols, databases, and runtime ports.
- `architecture/data-flows.md`: critical system flows.
- `architecture/tenant-isolation.md`: tenant isolation rules.
- `architecture/contracts.md`: REST, gRPC, and event contract rules.
- `architecture/eventing-and-outbox.md`: RabbitMQ, outbox, inbox, retries, and idempotency.
- `architecture/visual-architecture.md`: AWS infrastructure and observability diagrams.

## Product Visuals

- `product-screenshots.md`: annotated screenshots for the main CloudTenants application surfaces and Stripe Checkout flow.

## Security

- `security/threat-model.md`: practical threat model.
- `security/auth-session-model.md`: tokens, cookies, refresh, and logout.
- `security/secrets-and-config.md`: environment and secret handling.
- `security/rbac-and-tenant-access.md`: tenant roles and access rules.

## Runbooks

- `runbooks/local-development.md`: local setup and troubleshooting.
- `runbooks/ci-failure.md`: CI failure triage.
- `runbooks/database-migrations.md`: migration workflow.
- `runbooks/release.md`: release checklist.
- `runbooks/aws-deployment.md`: Terraform and ECS/Fargate deployment flow.
- `runbooks/auth-debugging.md`: auth/session debugging.

## ADRs

- `adr/ADR-001-rest-edge-grpc-internal.md`
- `adr/ADR-002-database-per-service.md`
- `adr/ADR-003-orchestrated-tenant-onboarding-saga.md`
- `adr/ADR-004-raw-sql-over-orm-in-nestjs-services.md`
