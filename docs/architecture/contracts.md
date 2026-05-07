# Contracts

CloudTenants treats contracts as first-class source. Runtime code must follow the checked-in contracts, and contract changes must be reviewed as API changes.

## REST

- Location: `contracts/openapi/gateway/v1/openapi.yaml`
- Owner: Gateway
- Used for public backend API shape.
- Response fields should be additive when possible.
- Removing fields, changing status codes, or changing error shapes is breaking.

## gRPC

- Location: `proto/cloudtenants/**/v1/*.proto`
- Owner: provider service for each package.
- Used for internal synchronous calls.
- Field numbers are permanent.
- Do not reuse removed field numbers.
- Prefer additive fields and new RPCs over changing semantics of existing RPCs.

## Events

- Schemas: `contracts/events/schemas`
- Examples: `contracts/events/examples`
- Used for RabbitMQ payload validation and consumer expectations.
- Events must include stable IDs, tenant context, correlation context, and schema version.

## Compatibility Rules

- Additive optional fields are usually safe.
- Required semantic changes need an ADR or explicit migration note.
- Consumers must ignore unknown event fields.
- Providers must preserve documented error codes and response envelopes.
- Contract tests must run before full-stack integration tests.

## Review Checklist

- Did the OpenAPI contract change?
- Did any protobuf service, message, or field change?
- Did an event schema or example change?
- Are consumers updated or backward compatible?
- Are runtime contract tests updated?
