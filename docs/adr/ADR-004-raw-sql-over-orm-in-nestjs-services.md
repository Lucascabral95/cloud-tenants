# ADR-004: Raw SQL Over ORM In NestJS Services

## Status

Accepted

## Context

CloudTenants is designed to demonstrate backend engineering decisions that hold up under high scale, failure, and operational scrutiny. The persistence layer needs to make indexes, constraints, idempotency, outbox behavior, and transaction boundaries explicit.

Prisma improved initial speed, but it also introduced generated clients, ORM-specific build steps, and an abstraction layer that hid important database behavior. For a system intended to showcase data ownership and operational rigor, that tradeoff was no longer aligned with the goal.

## Decision

NestJS services use raw SQL over PostgreSQL through the `pg` driver and service-local repository layers.

The source of truth for persistence is:

- handwritten SQL migrations
- explicit SQL queries in repositories
- explicit transaction control through a local unit-of-work abstraction

No ORM and no query builder are used in the NestJS services.

## Consequences

- Indexes, constraints, and query shape stay visible in code review.
- Transaction scope and idempotency behavior are explicit and testable.
- Build and Docker flows are simpler because no client generation step exists.
- Repository code is more verbose and requires stronger discipline.
- Engineers working on the service must understand PostgreSQL behavior directly.
