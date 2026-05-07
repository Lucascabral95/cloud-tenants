# Tenant Isolation

Tenant isolation is a backend invariant. UI filtering is not a security boundary.

## Required Rules

- Resolve `tenant_id` from authenticated identity, not from arbitrary request bodies.
- Every tenant-owned table stores `tenant_id`.
- Every tenant-scoped query filters by `tenant_id`.
- Every tenant-scoped unique constraint includes the tenant dimension when names are tenant-local.
- Every tenant-scoped index supports the actual access pattern, usually with `tenant_id` first.
- Audit and usage records must include the tenant that caused the event.

## Forbidden Patterns

- Selecting a project, audit row, usage row, or billing state by ID only.
- Accepting `tenant_id` from browser input as the authority.
- Returning "not yours" details that reveal another tenant's data exists.
- Joining across databases owned by different services.
- Reusing idempotency keys globally when the operation is tenant-scoped.

## Error Behavior

For tenant-owned resources:

- Missing resource in the current tenant should return `404`.
- Known resource in another tenant must also appear as `404`.
- Authenticated but insufficient role should return `403` only when the tenant membership is valid.

## Testing Requirements

Every new tenant-scoped endpoint should include tests for:

- Accessing own tenant data succeeds.
- Accessing another tenant's resource by ID fails.
- Search, filters, facets, and pagination do not leak another tenant.
- Mutations use the authenticated tenant even if request payload includes another tenant ID.
