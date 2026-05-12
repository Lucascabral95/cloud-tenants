# Auth Feature

Authentication and onboarding UI lives here.

Current scope:

- `api/auth.api.ts` wraps login, logout, session lookup, company registration, and onboarding status polling.
- `schemas/auth.schemas.ts` defines Zod validation for login and registration payloads.
- `hooks/use-login-form.ts` submits credentials, reloads the current session, persists Zustand session state, and redirects to the requested path or `/dashboard`.
- `hooks/use-register-company-form.ts` always forces `initial_plan_code` to `FREE` and redirects to the onboarding status page.
- `components/*` contains the full auth shell, provider presentation, footer links, password requirements, and both primary forms.

Runtime expectations:

- Next route handlers under `/api/auth/*` own the cookie/session bridge to the gateway.
- The registration flow is saga-based: `/auth/register` submits once, and `/auth/register/status` polls until the onboarding saga reaches a terminal state.
- Active tenant context is represented in `types.ts` as part of the authenticated session object.
