# CloudTenants

CloudTenants is a production-style multi-tenant SaaS platform built as a microservices monorepo. The MVP focuses on tenant onboarding, plan limits, usage metering, billing workflows, auditability, contracts, and observability.

Recent platform work tightened the AWS dev deployment path and the Stripe billing runtime:

- Terraform-backed AWS deploys now bootstrap per-account state, preserve ECR repositories on destroy, and sync Stripe runtime secrets into service configuration before apply.
- Billing supports hosted Stripe Checkout, Stripe Customer Portal, webhook-driven subscription updates, and ALB-derived success/cancel/portal URLs in deployed environments.
- The ECS database migrator image now normalizes shell scripts for Linux execution, which removes the Windows line-ending failure mode during one-off migration tasks.

## Documentation

- [Architecture](ARCHITECTURE.md)
- [Security](SECURITY.md)
- [Testing](TESTING.md)
- [Contributing](CONTRIBUTING.md)
- [Documentation index](docs/README.md)
- [Product screenshots](docs/product-screenshots.md)
- [Visual architecture diagrams](docs/architecture/visual-architecture.md)

## Product Screenshots

The current application screenshots are documented in [Product Screenshots](docs/product-screenshots.md). They cover the dashboard, projects, usage, billing, and Stripe Checkout flow.

## Architecture

External clients use REST through the API Gateway. Internal service-to-service calls use gRPC. Domain events flow through RabbitMQ with idempotent consumers and a reliable outbox for critical state changes.

```mermaid
flowchart LR
  Web[Next.js Web] --> Gateway[Go API Gateway]
  Gateway --> Auth[NestJS Auth]
  Gateway --> Saga[NestJS Saga Orchestrator]
  Gateway --> Project[Go Project]
  Gateway --> Usage[Go Usage]
  Gateway --> Audit[Go Audit]
  Saga --> Tenant[Go Tenant]
  Saga --> Billing[NestJS Billing]
  Saga --> Usage
  Billing --> Rabbit[(RabbitMQ)]
  Project --> Rabbit
  Usage --> Rabbit
  Rabbit --> Audit
```

## MVP Services

- `apps/web`: Next.js frontend, organized by product feature, with protected app routes, auth screens, reusable UI, TanStack Query, Zustand session state, and Zod validation.
- `apps/gateway`: Go REST edge gateway for authentication, routing, rate checks, monthly usage metering side effects, metrics, and correlation IDs.
- `apps/auth-service`: NestJS identity, credentials, refresh sessions, tenant memberships, and RBAC.
- `apps/tenant-service`: Go owner of tenant lifecycle and tenant status.
- `apps/billing-service`: NestJS plans, subscriptions, invoices, payments, Stripe checkout sessions, Stripe webhook processing, and plan change events.
- `apps/usage-service`: Go usage counters, quotas, Redis-backed rate checks, and limit events.
- `apps/project-service`: Go tenant-scoped projects with plan limit enforcement.
- `apps/audit-service`: Go append-only audit log service.
- `apps/saga-orchestrator`: NestJS orchestrated workflows and compensation state.

Notification is intentionally left for phase 2 to keep the MVP focused.

## Frontend

The web app is a SaaS operations console built with Next.js App Router, React, TypeScript, Tailwind, TanStack Query, React Hook Form, Zod, and Zustand.

Implemented routes:

- `/auth/login`: workspace-scoped login form with Zod validation and real session cookies.
- `/auth/register`: company registration form for tenant onboarding.
- `/dashboard`: composed tenant operations summary from project, usage and audit services.
- `/projects`: operations hub with filters, table and board views, detail drawer, tasks, notes, members, archive and restore.
- `/usage`: current tenant usage by metric.
- `/billing`: plan summary, Stripe checkout entry point, portal entry point, and invoice history.
- `/audit`: tenant audit log table.

Authentication flow:

- Next middleware protects private routes and blocks logged-in users from `/auth/login` and `/auth/register`.
- The web app stores `ct_access_token` as an httpOnly app cookie.
- Zustand stores the client session state.
- Internal Next route handlers under `/api/*` proxy calls to the Gateway and attach credentials.
- The local Docker stack ships with `NEXT_PUBLIC_DEMO_FALLBACK=false`, so `/dashboard` and `/projects` only surface real backend responses.

Frontend structure:

```text
apps/web/src/
  app/
  components/{layout,ui}/
  features/{auth,projects,billing,usage,audit,tenants}/
  shared/{api,config,providers,store,utils}/
```

## Contracts

- REST contracts live in `contracts/openapi/gateway/v1/openapi.yaml`.
- gRPC contracts live in `proto/cloudtenants/**/v1/*.proto`.
- Event contracts live in `contracts/events/schemas`.
- Event examples live in `contracts/events/examples`.

Every internal request must propagate `x-correlation-id`, `x-request-id`, `x-tenant-id`, and `x-user-id` when available. Critical commands carry an `idempotency_key`.

## Data Ownership

CloudTenants uses database-per-service with strict ownership boundaries.

- `auth_db`: users, credentials, refresh sessions, memberships, roles, invitations, auth outbox and idempotency.
- `tenant_db`: tenants, settings, lifecycle history, domains, tenant metadata and reliability tables.
- `billing_db`: plans, limits, features, subscriptions, invoices, payments, webhooks, billing outbox and idempotency.
- `usage_db`: quota rules, tenant limits, counters, usage events, rate rules, snapshots and reliability tables.
- `project_db`: projects, members, activity, labels, local limit cache and reliability tables.
- `audit_db`: append-only audit logs, exports, retention policies and ingestion failures.
- `orchestrator_db`: saga instances, saga steps, retries, compensations, timeouts, events and reliability tables.
- `notification_db`: reserved for phase 2 notification templates, preferences, deliveries and deduplication rules.

No service is allowed to read or write another service database directly. Cross-service references are logical IDs, not cross-database foreign keys.

## Database Migrations

Persistence is SQL-first. Every service owns its migrations under `apps/<service>/migrations`. NestJS services use raw SQL over PostgreSQL through a thin `pg`-based infrastructure layer, without ORM or query builder.

Migration layout:

```text
apps/<service>/migrations/
  000001_extensions.sql
  000002_core_schema.sql
  000003_reliability_schema.sql
  ...
```

The migration runner stores applied versions in `schema_migrations` inside each database and verifies file checksums before reusing an existing version.

Useful commands:

```powershell
make db-migrate
make db-migrate-auth
make db-migrate-tenant
make db-migrate-billing
make db-migrate-usage
make db-migrate-project
make db-migrate-audit
make db-migrate-saga
make db-migrate-notification
```

Recommended local flow:

```powershell
make infra-up
make db-migrate
npm install
```

The current schema includes:

- Auth: RBAC catalog, refresh session rotation metadata, invitations, auth domain events, outbox, inbox and idempotency.
- Tenant: tenant settings, lifecycle events, domains, metadata, outbox, inbox and idempotency.
- Billing: plan limits, plan features, subscription history, invoice lines, payment attempts, outbox, inbox and idempotency.
- Usage: quota rules, tenant plan limits, usage events, rate overrides, notification cooldowns, outbox, inbox and idempotency.
- Project: labels, workflow snapshots, local plan limit cache, outbox, inbox and idempotency.
- Audit: retention policies, export requests and ingestion failure tracking.
- Saga: step attempts, compensations, timeouts, saga events, outbox, inbox and idempotency.

## Local Infrastructure

Copy `.env.example` to `.env`, then start infrastructure:

```powershell
make dev-up
```

For a complete local demo-ready runtime, use:

```powershell
make demo-ready
```

This starts the stack, applies migrations, runs the operational doctor, and seeds a reusable demo tenant.

Local services:

- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`
- RabbitMQ: `localhost:5672`
- RabbitMQ UI: `http://localhost:15672`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3001`
- Loki: `http://localhost:3100`
- Tempo OTLP HTTP: `http://localhost:4318`

Useful local commands:

```powershell
make doctor                    # Diagnose local tools, Docker, ports, health and migrations
make seed-dev                  # Create or reuse local demo data through the Gateway
make demo-ready                # Start, migrate, diagnose and seed the local stack
make dev-up                    # Start the full local Docker stack without rebuilding
make dev-build-up              # Build images and start the full local Docker stack
make dev-down                  # Stop the local Docker stack
make dev-reset                 # Stop stack and remove compose volumes
make infra-up                  # Start infrastructure services only
make db-migrate                # Apply all service migrations
make docker-build-web          # Build only the Next.js web image
make dev-recreate-web          # Recreate only the Next.js web container
make docker-build-api          # Build Gateway, Project, Usage and Audit images
make dev-recreate-api          # Recreate Gateway, Project, Usage and Audit
make dev-refresh-api           # Rebuild and recreate Gateway, Project, Usage and Audit
make docker-build-nest         # Build Auth, Billing and Saga images
make dev-recreate-nest         # Recreate Auth, Billing and Saga containers
make rabbitmq-reset            # Remove only RabbitMQ container and local volume
```

Docker update flow:

- If you changed the full stack or want the simplest full rebuild, run `make dev-build-up`.
- If you changed only `gateway`, `project-service`, `usage-service`, or `audit-service`, run `make dev-refresh-api`.
- If you changed only `auth-service`, `billing-service`, or `saga-orchestrator`, run `make docker-build-nest` and then `make dev-recreate-nest`.
- If you changed only the Next.js frontend, run `make docker-build-web` and then `make dev-recreate-web`.
- If you only need to recreate containers without rebuilding images, use `make dev-recreate-api`, `make dev-recreate-nest`, or `make dev-recreate-web`.

## AWS Infrastructure

Terraform lives in `infra/terraform` and provisions the AWS runtime:

- ECS Fargate for web, gateway and backend services.
- ECR repositories for container images.
- RDS PostgreSQL with one database per service.
- Secrets Manager for runtime secrets and database URLs.
- Amazon MQ RabbitMQ, ElastiCache, ALB, CloudWatch and private service discovery.

Useful AWS commands:

```powershell
make aws-sync-stripe-vars
make tf-validate
make deploy-plan
make deploy-apply
make deploy-migrate
make deploy-smoke
```

Read `docs/runbooks/aws-deployment.md` before applying infrastructure.

Stripe deploy note:

- Local `.env` can keep localhost redirect URLs for frontend development.
- `make aws-sync-stripe-vars` copies Stripe secrets and price IDs from `.env` into `infra/terraform/envs/dev/terraform.tfvars`, but intentionally leaves redirect URLs blank.
- Terraform then derives deployed Stripe URLs from the ALB public base URL, so AWS does not inherit `localhost` success, cancel, or portal return URLs.

If `http://localhost:3000/auth/login` returns `404` after frontend changes, rebuild and recreate only the web container:

```powershell
make docker-build-web
make dev-recreate-web
```

The `web` container runs from a bind mount and picks up source changes on `make dev-up`. The Go API services run from built images. After changing `gateway`, `project-service`, `usage-service` or `audit-service`, refresh only that API slice with:

```powershell
make docker-build-api
make dev-recreate-api
```

If `/dashboard` or `/projects` reports that the route is declared but not implemented, the running API containers are stale. If the UI reports `SCHEMA_MIGRATION_REQUIRED`, run the matching service migration first and then recreate the API services.

RabbitMQ uses a named Docker volume and a stable Erlang cookie to avoid local `.erlang.cookie` permission issues on Windows.

Default seeded demo credentials:

```text
Workspace: acme-ops
Email: owner@acme-ops.test
Password: CloudTenants1!
```

`make seed-dev` writes a non-sensitive summary to `.tmp/dev-seed.json`.

## Validation

```powershell
go test ./apps/gateway/... ./apps/tenant-service/... ./apps/usage-service/... ./apps/project-service/... ./apps/audit-service/...
```

When Node dependencies are installed with npm:

```powershell
npm install
npm run test --workspaces --if-present
npm run lint --workspaces --if-present
```

Migration validation:

```powershell
make db-migrate
npm run lint --workspace=@cloudtenants/auth-service
npm run lint --workspace=@cloudtenants/billing-service
npm run lint --workspace=@cloudtenants/saga-orchestrator
```

Frontend-only validation:

```powershell
npm run lint --workspace=@cloudtenants/web
npm run test --workspace=@cloudtenants/web
```

On some Windows environments, `next build` can fail before compilation with `spawn EPERM` when Next.js starts its build worker. In that case, `tsc --noEmit` is still the primary code validation signal until local permissions are fixed.

## Technical Decisions

Initial ADRs are stored in `docs/adr`:

- ADR-001: REST at the edge and gRPC internally.
- ADR-002: Database per service.
- ADR-003: Orchestrated saga for tenant onboarding.
- ADR-004: Raw SQL over ORM in NestJS services.

Additional architecture documents live under `docs/architecture`, and operational runbooks live under `docs/runbooks`.

## Roadmap

1. Stabilize contracts first: OpenAPI, protobuf, and event schemas.
2. Implement Gateway health, metrics, correlation, JWT validation, and gRPC clients.
3. Implement Auth, Tenant, Billing, Usage, Project, Audit, and Saga Orchestrator MVP flows.
4. Add contract tests, integration tests with Testcontainers, and E2E flows.
5. Add full observability with Prometheus, Grafana, Loki, and Tempo.
6. Harden CI/CD and AWS deployment workflows for production promotion.
