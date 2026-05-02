# ADR-002: Database per Service

## Status

Accepted

## Context

CloudTenants models independent domains with different write patterns and ownership boundaries. Sharing tables would couple services and make autonomy unclear.

## Decision

Each service owns its database schema and no service reads or writes another service database directly.

## Consequences

- Services communicate through gRPC or events instead of shared tables.
- Data duplication is allowed when it is explicitly event-driven.
- Cross-service workflows need sagas and contracts.
- Local development uses one PostgreSQL container with multiple logical databases.
