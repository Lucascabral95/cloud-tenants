# ADR-001: REST at the Edge and gRPC Internally

## Status

Accepted

## Context

The frontend needs a stable, easy-to-consume public API. Internal services need stricter contracts, efficient service-to-service calls, and compatibility checks.

## Decision

CloudTenants exposes REST through the API Gateway and uses gRPC for synchronous internal communication.

## Consequences

- Frontend integration remains simple and standard.
- Internal APIs are strongly typed through protobuf.
- The Gateway translates HTTP concerns into internal gRPC calls.
- Breaking changes are checked with Buf before they reach runtime.
