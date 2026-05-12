# Billing Feature

Billing and plan management UI lives here.

Current scope:

- `api/billing.api.ts` exposes summary, plans, invoices, direct upgrade, Stripe checkout session creation, and Stripe portal session creation.
- `hooks/use-billing-summary.ts`, `use-billing-plans.ts`, and `use-billing-invoices.ts` load the current billing state for `/billing`.
- `hooks/use-upgrade-plan.ts` starts Stripe Checkout for `PRO` and `ENTERPRISE`, validates the returned hosted checkout URL, and opens the Stripe portal when the tenant already has a Stripe customer.
- `components/plan-upgrade-panel.tsx` renders the subscription snapshot, plan comparison cards, invoice history, checkout success/cancel banners, and the portal button.

Current business rules reflected in the UI:

- `FREE` is included and not purchasable.
- `PRO` is displayed as 20 USD/month with 30 projects, 10 users, and 50,000 monthly requests.
- `ENTERPRISE` is displayed as 50 USD/month with 100 projects, 50 users, and 250,000 monthly requests.
- Plan changes are finalized by webhook processing; the post-checkout screen only shows that Stripe confirmed the checkout and waits for the backend subscription refresh.
