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

- `apps/web`: Next.js frontend, organized by product feature.
- `apps/gateway`: Go REST edge gateway for authentication, routing, rate limiting, metrics, and correlation IDs.
- `apps/auth-service`: NestJS identity, credentials, refresh sessions, tenant memberships, and RBAC.
- `apps/tenant-service`: Go owner of tenant lifecycle and tenant status.
- `apps/billing-service`: NestJS plans, subscriptions, invoices, payments, and plan change events.
- `apps/usage-service`: Go usage counters, quotas, Redis-backed rate checks, and limit events.
- `apps/project-service`: Go tenant-scoped projects with plan limit enforcement.
- `apps/audit-service`: Go append-only audit log service.
- `apps/saga-orchestrator`: NestJS orchestrated workflows and compensation state.

Notification is intentionally left for phase 2 to keep the MVP focused.

## Contracts

- REST contracts live in `contracts/openapi/gateway/v1/openapi.yaml`.
- gRPC contracts live in `proto/cloudtenants/**/v1/*.proto`.
- Event contracts live in `contracts/events/schemas`.
- Event examples live in `contracts/events/examples`.

Every internal request must propagate `x-correlation-id`, `x-request-id`, `x-tenant-id`, and `x-user-id` when available. Critical commands carry an `idempotency_key`.

## Local Infrastructure

Copy `.env.example` to `.env`, then start infrastructure:

```powershell
docker compose -f deploy/compose/docker-compose.yml up -d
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
