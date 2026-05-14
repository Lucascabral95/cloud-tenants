# CloudTenants Architecture

CloudTenants is a multi-tenant SaaS platform built as a microservices monorepo. The system is intentionally designed around service ownership, tenant isolation, explicit contracts, SQL-first persistence, and distributed workflow reliability.

## System Shape

External clients call the Next.js web app and the Go API Gateway. The Gateway is the only public REST edge for backend APIs. Internal service-to-service communication is synchronous gRPC where a request needs an immediate answer, and RabbitMQ events where side effects can be eventually consistent.

```mermaid
flowchart LR
  Web[Next.js Web BFF] --> Gateway[Go API Gateway]
  Gateway --> Auth[NestJS Auth Service]
  Gateway --> Project[Go Project Service]
  Gateway --> Usage[Go Usage Service]
  Gateway --> Audit[Go Audit Service]
  Gateway --> Billing[NestJS Billing Service]
  Gateway --> Saga[NestJS Saga Orchestrator]
  Saga --> Tenant[Go Tenant Service]
  Saga --> Auth
  Saga --> Billing
  Saga --> Usage
  Project --> RabbitMQ[(RabbitMQ)]
  Billing --> RabbitMQ
  Usage --> RabbitMQ
  RabbitMQ --> Audit
```

## Service Responsibilities

- `apps/web`: Next.js App Router UI and BFF route handlers.
- `apps/gateway`: public REST edge, auth enforcement, routing, request accounting, correlation IDs, and API composition.
- `apps/auth-service`: users, credentials, refresh sessions, tenant memberships, and RBAC.
- `apps/tenant-service`: tenant lifecycle, status, slugs, and tenant metadata.
- `apps/billing-service`: plans, subscriptions, invoices, payments, idempotent plan upgrades, and billing events.
- `apps/usage-service`: plan limits, usage counters, rate checks, and usage events.
- `apps/project-service`: tenant-scoped project operations, project tasks, labels, members, notes, and activity.
- `apps/audit-service`: append-only tenant audit trail and query facets.
- `apps/saga-orchestrator`: distributed onboarding workflow state, retries, and compensations.

Notification is reserved for a later phase and should not be treated as an active production dependency yet.

## Data Ownership

Each service owns its PostgreSQL database. Direct cross-service database reads are forbidden. Cross-service references are logical IDs, not foreign keys across databases.

- `auth_db`: identity, credentials, sessions, memberships, invitations, auth outbox, and idempotency.
- `tenant_db`: tenant records, lifecycle state, domains, metadata, outbox, and idempotency.
- `billing_db`: plans, subscriptions, invoices, payments, subscription history, outbox, and idempotency.
- `usage_db`: usage counters, plan limits, usage events, rate rules, snapshots, outbox, and idempotency.
- `project_db`: projects, tasks, labels, members, notes, activity, local limit cache, outbox, and idempotency.
- `audit_db`: audit logs, query indexes, retention policies, exports, and ingestion failures.
- `orchestrator_db`: saga instances, steps, attempts, compensations, timeouts, events, outbox, and idempotency.

## Core Rules

- REST is public-edge only. Internal synchronous calls use gRPC.
- Every tenant-scoped row stores `tenant_id`.
- Every tenant-scoped query filters by `tenant_id`.
- Critical writes require idempotency keys.
- Events include `event_id`, `tenant_id`, `correlation_id`, and `schema_version`.
- No service logs plaintext secrets, passwords, refresh tokens, or full SQL with sensitive values.
- Database migrations are the source of truth; ORM metadata is not part of the system.

## Important Flows

- Register company: Web BFF -> Gateway -> Saga Orchestrator -> Tenant/Auth/Billing/Usage.
- Login: Web BFF -> Gateway -> Auth Service, then httpOnly app cookies are set by the BFF.
- Refresh session: Web BFF refreshes expired access sessions through Auth and rotates refresh tokens.
- Project create: Gateway validates identity and quota, Project persists state, Usage records consumption, Audit records traceability.
- Billing upgrade: Billing changes subscription state idempotently and synchronizes Usage plan limits.

## Documentation Map

- Detailed architecture: `docs/architecture/overview.md`
- Visual architecture diagrams: `docs/architecture/visual-architecture.md`
- Service catalog: `docs/architecture/service-catalog.md`
- Data flows: `docs/architecture/data-flows.md`
- Tenant isolation: `docs/architecture/tenant-isolation.md`
- Contracts: `docs/architecture/contracts.md`
- Eventing and outbox: `docs/architecture/eventing-and-outbox.md`
- Security policy: `SECURITY.md`
- Testing strategy: `TESTING.md`
- Contribution workflow: `CONTRIBUTING.md`
