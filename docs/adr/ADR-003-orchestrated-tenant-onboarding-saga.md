# ADR-003: Orchestrated Tenant Onboarding Saga

## Status

Accepted

## Context

Tenant onboarding creates resources across Tenant, Auth, Billing, and Usage. Partial failure can leave the product in a state that is difficult to explain to users or support.

## Decision

Tenant onboarding is controlled by the Saga Orchestrator. Each step is persisted, idempotent, retryable, and has explicit compensation where applicable.

## Consequences

- The workflow is visible and debuggable.
- Failures can be compensated in a predictable order.
- The orchestrator must own saga state and cannot contain service business logic.
- Participants must expose idempotent commands.
