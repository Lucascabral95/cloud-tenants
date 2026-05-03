# CloudTenants

CloudTenants is a production-style multi-tenant SaaS platform built as a microservices monorepo. The MVP focuses on tenant onboarding, plan limits, usage metering, billing workflows, auditability, contracts, and observability.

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

- `apps/web`: Next.js frontend, organized by product feature, with protected app routes, auth screens, reusable UI, TanStack Query, Zustand session state, Zod validation, and demo fallback while backend endpoints are still incomplete.
- `apps/gateway`: Go REST edge gateway for authentication, routing, rate limiting, metrics, and correlation IDs.
- `apps/auth-service`: NestJS identity, credentials, refresh sessions, tenant memberships, and RBAC.
- `apps/tenant-service`: Go owner of tenant lifecycle and tenant status.
- `apps/billing-service`: NestJS plans, subscriptions, invoices, payments, and plan change events.
- `apps/usage-service`: Go usage counters, quotas, Redis-backed rate checks, and limit events.
- `apps/project-service`: Go tenant-scoped projects with plan limit enforcement.
- `apps/audit-service`: Go append-only audit log service.
- `apps/saga-orchestrator`: NestJS orchestrated workflows and compensation state.

Notification is intentionally left for phase 2 to keep the MVP focused.

## Frontend

The web app is a SaaS operations console built with Next.js App Router, React, TypeScript, Tailwind, TanStack Query, React Hook Form, Zod, and Zustand.

Implemented routes:

- `/auth/login`: login form with Zod validation and demo credentials.
- `/auth/register`: company registration form for tenant onboarding.
- `/dashboard`: tenant, user, plan, usage, project, and audit overview.
- `/projects`: project list and project creation form.
- `/usage`: current tenant usage by metric.
- `/billing`: plan upgrade workflow entry point.
- `/audit`: tenant audit log table.

Authentication flow:

- Next middleware protects private routes and blocks logged-in users from `/auth/login` and `/auth/register`.
- The web app stores `ct_access_token` as an httpOnly app cookie.
- Zustand stores the client session state.
- Internal Next route handlers under `/api/*` proxy calls to the Gateway and attach credentials.
- Demo fallback is enabled by default when Gateway endpoints return `501` or are unavailable. Disable it with `NEXT_PUBLIC_DEMO_FALLBACK=false`.

Default demo login:

```text
Email: owner@acme.test
Password: CloudTenants123
Workspace: acme
```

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

## Local Infrastructure

Copy `.env.example` to `.env`, then start infrastructure:

```powershell
make dev-up
```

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
make dev-up                    # Start the full local Docker stack without rebuilding
make dev-build-up              # Build images and start the full local Docker stack
make dev-down                  # Stop the local Docker stack
make dev-reset                 # Stop stack and remove compose volumes
make infra-up                  # Start infrastructure services only
make docker-build-web          # Build only the Next.js web image
make dev-recreate-web          # Recreate only the Next.js web container
make docker-build-nest         # Build Auth, Billing and Saga images
make dev-recreate-nest         # Recreate Auth, Billing and Saga containers
make rabbitmq-reset            # Remove only RabbitMQ container and local volume
```

If `http://localhost:3000/auth/login` returns `404` after frontend changes, rebuild and recreate only the web container:

```powershell
make docker-build-web
make dev-recreate-web
```

RabbitMQ uses a named Docker volume and a stable Erlang cookie to avoid local `.erlang.cookie` permission issues on Windows.

## Validation

```powershell
go test ./apps/gateway/... ./apps/tenant-service/... ./apps/usage-service/... ./apps/project-service/... ./apps/audit-service/...
```

When Node dependencies are installed with npm:

```powershell
npm install
npm run prisma:generate
npm run test --workspaces --if-present
npm run lint --workspaces --if-present
```

`npm install` runs Prisma generation automatically in normal environments. The explicit `npm run prisma:generate` command is useful after editing a service `schema.prisma` or when dependencies were installed with scripts disabled.

Frontend-only validation:

```powershell
npm run lint --workspace=@cloudtenants/web
npm run test --workspace=@cloudtenants/web
```

On some Windows environments, `next build` can fail before compilation with `spawn EPERM` when Next.js starts its build worker. In that case, `tsc --noEmit` is still the primary code validation signal until local permissions are fixed.

NestJS services generate Prisma clients into service-local paths. Their Dockerfiles verify the generated client exists in `dist/infrastructure/prisma/generated/client` so containers fail during build instead of failing at runtime.

## Technical Decisions

Initial ADRs are stored in `docs/adr`:

- ADR-001: REST at the edge and gRPC internally.
- ADR-002: Database per service.
- ADR-003: Orchestrated saga for tenant onboarding.

## Roadmap

1. Stabilize contracts first: OpenAPI, protobuf, and event schemas.
2. Implement Gateway health, metrics, correlation, JWT validation, and gRPC clients.
3. Implement Auth, Tenant, Billing, Usage, Project, Audit, and Saga Orchestrator MVP flows.
4. Add contract tests, integration tests with Testcontainers, and E2E flows.
5. Add full observability with Prometheus, Grafana, Loki, and Tempo.
6. Add CI/CD and Terraform AWS deployment.
