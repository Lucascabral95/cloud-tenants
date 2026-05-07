# Threat Model

This threat model focuses on practical risks for the current CloudTenants architecture.

## Assets

- User credentials and password hashes.
- Refresh sessions and access tokens.
- Tenant data and project records.
- Billing plan and subscription state.
- Usage counters and quota enforcement.
- Audit trail integrity.
- Internal API token and service credentials.
- CI/CD secrets.

## Primary Threats

| Area | Threat | Mitigation |
| --- | --- | --- |
| Web/BFF | Cookie theft through XSS | httpOnly cookies, no token exposure to client JS, React escaping |
| Gateway | Missing auth on route | route-level tests, default deny for private routes |
| Auth | Credential stuffing | invalid credential handling, future rate limits |
| Tenant data | Cross-tenant access | tenant-derived identity, tenant-scoped SQL, integration tests |
| Refresh tokens | Token replay | hashed storage, rotation, revocation |
| SQL | Injection | parameterized queries only |
| Events | Duplicate delivery | idempotent consumers and inbox/outbox tables |
| Audit | Tampering | append-only model and restricted write paths |
| CI | Secret leakage | GitHub secrets, secret scanning, no plaintext logs |
| Docker local | Dev credentials reused | documented dev-only credentials and production secret policy |

## Highest Priority Controls

- Enforce tenant isolation in every repository query.
- Keep refresh tokens opaque and hashed.
- Reject direct browser access to internal service endpoints.
- Validate public payloads at the Gateway/BFF boundary.
- Keep contracts and tests aligned with runtime behavior.
