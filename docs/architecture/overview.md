# Architecture Overview

CloudTenants uses a microservices architecture to demonstrate tenant isolation, ownership of data, distributed workflows, contracts, and observability.

The root `ARCHITECTURE.md` is the public entry point. This document expands the internal rules and should be kept aligned with ADRs and service contracts.

## Boundaries

- Auth owns users, credentials, sessions, invitations, memberships, and tenant-scoped roles.
- Tenant owns the organization lifecycle and status history.
- Billing owns plans, subscriptions, invoices, payments, and commercial capabilities.
- Usage owns quotas, counters, usage snapshots, and limit events.
- Project owns tenant projects and project activity.
- Audit owns immutable functional traceability.
- Saga Orchestrator owns critical distributed workflows and compensation state.

## Communication

- REST is used only at the public edge through the Gateway.
- gRPC is used for synchronous internal calls.
- RabbitMQ events are used for side effects and eventual consistency.
- PostgreSQL is split by service database.
- Redis is used for operational counters and fast usage checks.

## Non-negotiable Rules

- No service reads another service database.
- Every business entity that belongs to a tenant stores `tenant_id`.
- Every tenant-scoped query filters by `tenant_id`.
- Critical write operations are idempotent.
- Events include `event_id`, `tenant_id`, `correlation_id`, and `schema_version`.

## Supporting Documents

- `service-catalog.md`: ownership, databases, ports and runtime responsibilities.
- `data-flows.md`: critical request and workflow paths.
- `tenant-isolation.md`: tenant isolation rules and test expectations.
- `contracts.md`: REST, gRPC and event compatibility policy.
- `eventing-and-outbox.md`: event publication and consumer reliability.
