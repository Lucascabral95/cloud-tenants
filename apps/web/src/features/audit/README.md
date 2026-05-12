# Audit Feature

Tenant-facing audit exploration lives here.

Current scope:

- `api/audit.api.ts` wraps `/api/audit/logs` and `/api/audit/facets`.
- `hooks/use-audit-logs.ts` provides cursor-based pagination and facets loading through TanStack Query.
- `components/audit-console.tsx` renders the full audit screen with exact-match filters, date range filters, cursor pagination, and an event detail drawer.
- `components/audit-log-table.tsx` renders the tabular list used by `/audit`.

Behavior:

- Filters are mirrored into the URL search params so the view is shareable and back/forward-safe.
- Date filters are normalized to UTC start/end boundaries before hitting the API.
- The UI is tenant-scoped and expects the gateway to enforce identity and consume monthly usage where applicable.
