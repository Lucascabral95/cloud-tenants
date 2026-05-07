# Eventing And Outbox

RabbitMQ is used for side effects, auditability, and eventual consistency. Critical domain changes should not rely on best-effort publish after commit.

## Principles

- Persist the domain change and outbox record in the same database transaction.
- Publish events from the outbox after commit.
- Consumers must be idempotent.
- Event handlers must tolerate duplicate delivery.
- Events carry correlation IDs for traceability.

## Event Envelope

Every event should include:

- `event_id`
- `event_type`
- `schema_version`
- `tenant_id`
- `occurred_at`
- `correlation_id`
- `producer`
- `payload`

## Inbox And Idempotency

Consumers should record processed event IDs when duplicate processing would cause incorrect state. Idempotency storage belongs to the consumer's database.

## Failure Handling

- Publish failures remain in the outbox for retry.
- Consumer failures should be retried with bounded backoff.
- Poison messages should move to a dead-letter or ingestion failure table.
- Audit ingestion failures should be queryable for operations debugging.

## What Belongs In Events

Events should describe business facts, not internal implementation details. Examples:

- `project.created`
- `project.archived`
- `billing.plan_changed`
- `usage.limit_exceeded`
- `tenant.onboarding_completed`
