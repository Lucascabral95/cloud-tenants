# Usage Feature

Tenant usage, quota, and consumption timeline UI lives here.

Current scope:

- `api/usage.api.ts` wraps `/api/usage/current` and `/api/usage/events`.
- `hooks/use-current-usage.ts` and `use-usage-events.ts` expose the current period summary and recent events through TanStack Query.
- `components/usage-summary.tsx` renders `/usage`, including current period cards, metric bars, quota health, and a recent event timeline.

Behavior:

- The UI expects `monthly_requests`, `projects`, and `users` metrics, but will render any additional metrics returned by the API.
- Unlimited limits are rendered distinctly from bounded plan quotas.
- Event presentation translates low-level source values into human-readable operational activity, which makes the usage page suitable for support and plan-debugging workflows.
