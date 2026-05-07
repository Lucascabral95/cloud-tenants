# RBAC And Tenant Access

RBAC is tenant-scoped. A user can belong to multiple tenants, and each membership carries roles for that tenant.

## Concepts

- User: global identity record.
- Tenant: workspace/company boundary.
- Membership: relation between user and tenant.
- Role: permissions granted inside one tenant.

## Current Role Expectations

- `OWNER`: full tenant administration.
- Additional roles can be added later for admin, billing, auditor, and member responsibilities.

## Access Rules

- Login requires valid credentials and active membership in the requested workspace.
- A user's role in one tenant does not grant permissions in another tenant.
- Billing and audit views should require stronger roles than regular project views.
- Backend authorization should not rely on hidden UI controls.

## Tests Required For New Permissions

- Allowed role succeeds.
- Missing role returns `403`.
- Same user in another tenant does not gain access.
- Inactive membership cannot access tenant data.
