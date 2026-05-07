# Data Flows

## Register Company

```mermaid
sequenceDiagram
  participant Browser
  participant Web as Next.js BFF
  participant Gateway
  participant Saga
  participant Tenant
  participant Auth
  participant Billing
  participant Usage

  Browser->>Web: POST /api/auth/register
  Web->>Gateway: POST /api/v1/auth/register-company
  Gateway->>Saga: StartTenantOnboarding
  Saga->>Tenant: Create tenant
  Saga->>Auth: Create owner user and membership
  Saga->>Billing: Create trial/free subscription
  Saga->>Usage: Initialize tenant limits
  Saga-->>Gateway: saga_id, status
  Gateway-->>Web: 202 Accepted
  Web-->>Browser: onboarding status page
```

The registration endpoint starts the workflow and returns quickly. Completion is observed by polling onboarding status.

## Login And Refresh

```mermaid
sequenceDiagram
  participant Browser
  participant Web as Next.js BFF
  participant Gateway
  participant Auth

  Browser->>Web: POST /api/auth/login
  Web->>Gateway: POST /api/v1/auth/login
  Gateway->>Auth: Validate credentials and membership
  Auth-->>Gateway: access token and refresh token
  Gateway-->>Web: token pair
  Web-->>Browser: httpOnly cookies
  Browser->>Web: GET /api/auth/session
  Web->>Gateway: GET /api/v1/me
  Gateway-->>Web: identity
```

When the access token expires, the BFF refreshes once with the refresh cookie, rotates cookies, and retries the session lookup.

## Project Create

```mermaid
sequenceDiagram
  participant Web
  participant Gateway
  participant Usage
  participant Project
  participant Audit

  Web->>Gateway: POST /api/v1/projects
  Gateway->>Usage: Check projects quota
  Gateway->>Project: Create project
  Project-->>Gateway: project
  Gateway->>Usage: Record project consumption
  Gateway->>Audit: Append project.created
  Gateway-->>Web: created project
```

The project is tenant-scoped. Usage and audit must use the same tenant and correlation ID.

## Billing Upgrade

```mermaid
sequenceDiagram
  participant Web
  participant Gateway
  participant Billing
  participant Usage
  participant Audit

  Web->>Gateway: POST /api/v1/billing/upgrade
  Gateway->>Billing: Upgrade subscription with Idempotency-Key
  Billing-->>Gateway: subscription state
  Gateway->>Usage: Sync plan limits
  Gateway->>Audit: Append billing.plan_changed
  Gateway-->>Web: current plan
```

Repeated requests with the same idempotency key and same payload must return the original result. Same key with a different payload must fail.

## Audit Query

```mermaid
sequenceDiagram
  participant Web
  participant Gateway
  participant Audit

  Web->>Gateway: GET /api/v1/audit/logs?filters
  Gateway->>Audit: Query tenant logs
  Audit-->>Gateway: items, next_cursor, facets
  Gateway-->>Web: paginated audit response
```

The cursor is opaque to clients and must not allow cross-tenant access.
