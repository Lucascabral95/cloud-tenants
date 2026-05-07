# Service Catalog

## Web

- Path: `apps/web`
- Runtime: Next.js, React, TypeScript
- Responsibility: browser UI, BFF route handlers, protected routes, session state.
- Public port: `3000`
- Calls: Gateway REST through internal Docker URL in Compose.

## Gateway

- Path: `apps/gateway`
- Runtime: Go
- Responsibility: public REST edge, auth enforcement, request accounting, correlation IDs, metrics, API composition.
- Public port: `8080`
- Calls: Auth, Tenant, Billing, Usage, Project, Audit, and Saga over internal HTTP/gRPC according to endpoint behavior.

## Auth Service

- Path: `apps/auth-service`
- Runtime: NestJS, raw SQL with `pg`
- Database: `auth_db`
- Responsibility: users, password credentials, refresh sessions, memberships, roles, invitations, auth idempotency, auth outbox.
- Local HTTP port: `3002`
- Internal gRPC port: `50051`

## Tenant Service

- Path: `apps/tenant-service`
- Runtime: Go
- Database: `tenant_db`
- Responsibility: tenant identity, slug ownership, lifecycle status, domains, metadata.
- Local HTTP port: `8082`
- Internal gRPC port: `50052`

## Billing Service

- Path: `apps/billing-service`
- Runtime: NestJS, raw SQL with `pg`
- Database: `billing_db`
- Responsibility: plans, subscriptions, invoices, payments, billing idempotency, plan history, billing outbox.
- Local HTTP port: `3003`
- Internal gRPC port: `50053`

## Usage Service

- Path: `apps/usage-service`
- Runtime: Go
- Database: `usage_db`
- Cache: Redis
- Responsibility: quota rules, tenant plan limits, counters, rate checks, usage events, snapshots.
- Local HTTP port: `8083`
- Internal gRPC port: `50054`

## Project Service

- Path: `apps/project-service`
- Runtime: Go
- Database: `project_db`
- Responsibility: tenant projects, tasks, labels, members, notes, activity, archive/restore, local plan limit cache.
- Local HTTP port: `8084`
- Internal gRPC port: `50055`

## Audit Service

- Path: `apps/audit-service`
- Runtime: Go
- Database: `audit_db`
- Responsibility: append-only audit logs, cursor pagination, facets, retention and exports.
- Internal HTTP port: `8085`
- Internal gRPC port: `50056`
- Exposure: not published to host by Docker Compose; Gateway is the public access path.

## Saga Orchestrator

- Path: `apps/saga-orchestrator`
- Runtime: NestJS, raw SQL with `pg`
- Database: `orchestrator_db`
- Responsibility: tenant onboarding workflow state, retries, compensation, saga events, idempotency.
- Local HTTP port: `3004`
- Internal gRPC port: `50057`

## Notification Service

- Path: `apps/notification-service`
- Database: `notification_db`
- Status: reserved for phase 2.
- Responsibility: templates, preferences, deliveries, and deduplication when implemented.
