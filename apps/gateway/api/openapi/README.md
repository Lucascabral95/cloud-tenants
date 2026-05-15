# Gateway OpenAPI

The canonical Gateway REST contract lives at:

`contracts/openapi/gateway/v1/openapi.yaml`

This directory is intentionally not a second source of truth. Keep generated artifacts here only and edit the hand-written contract in `contracts/openapi/gateway/v1/openapi.yaml`.

The Gateway also exposes generated Swagger documentation from Go annotations:

- `GET /docs`: redirects to the Swagger UI.
- `GET /docs/`: Swagger UI for the public Gateway API.
- `GET /docs/doc.json`: generated Swagger document used by the UI.

Regenerate the Swagger artifacts with `make gateway-swagger`. The generated files live under `apps/gateway/internal/http/swagger`.

Current public surface covered by the contract includes:

- Auth login, refresh, logout, current identity, and onboarding status.
- Dashboard summary aggregation.
- Project listing, creation, labels, detail subresources, task, note, member, archive, and restore flows.
- Usage current summary and usage events.
- Billing summary, plans, invoices, direct upgrade, Stripe checkout session, Stripe portal session, and Stripe webhook ingress.
- Audit log listing and audit filter facets.

Implementation notes:

- The Go gateway in `apps/gateway/internal/http/server.go` is the runtime implementation behind this contract.
- `GET /api/v1/tenants/current` is still declared in the contract and proxied by the web layer, but the gateway itself keeps it in the MVP placeholder list today.
- Keep correlation and idempotency requirements aligned with the OpenAPI document whenever handlers change.
