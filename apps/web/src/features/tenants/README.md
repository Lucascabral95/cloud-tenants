# Tenants Feature

Tenant context helpers live here.

Current scope:

- `api/tenant.api.ts` wraps `/api/tenants/current`.
- `hooks/use-current-tenant.ts` exposes the active tenant through TanStack Query.

Important caveat:

- The Next route handler for `/api/tenants/current` can fall back to demo tenant data when demo mode is enabled or when the gateway route is still unimplemented.
- The public contract already includes `/tenants/current`, but the gateway still keeps that route in its MVP placeholder set today.

In practice, most live tenant context in the web app still comes from the authenticated session object in `features/auth/types.ts` and the global session store.
