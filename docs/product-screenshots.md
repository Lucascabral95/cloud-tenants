# Product Screenshots

This page documents the current CloudTenants application screenshots stored in `public/assets/img`. The images are intended for README, PR, portfolio, and architecture review material, and should represent real product surfaces rather than decorative mockups.

The numbered screenshots follow the main operator journey: workspace overview, project operations, usage metering, billing upgrade, and Stripe hosted checkout.

## Screenshot Index

| File | Surface | What it demonstrates |
| --- | --- | --- |
| `cloud-tenants-1.png` | Tenant operations dashboard | Workspace health, project quota, audit signal, quick project creation, and recent project activity. |
| `cloud-tenants-2.png` | Projects operations hub | Tenant-scoped project creation, project search, filters, status/priority views, and operations table. |
| `cloud-tenants-3.png` | Usage console | Current billing period, monthly request counters, project/user limits, quota health, and recent usage events. |
| `cloud-tenants-4.png` | Billing console | Current subscription, plan limits, Pro/Enterprise upgrade options, and Stripe Checkout entry points. |
| `cloud-tenants-5.png` | Stripe Checkout | Hosted Stripe subscription checkout for the Pro plan in test mode. |

## Application Flow

### 1. Tenant Operations Dashboard

![Tenant operations dashboard](../public/assets/img/cloud-tenants-1.png)

The dashboard is the primary operations landing page after authentication. It aggregates tenant health, active projects, quota pressure, audit activity, operational alerts, quick project creation, and recent project status into a single workspace view.

### 2. Projects Operations Hub

![Projects operations hub](../public/assets/img/cloud-tenants-2.png)

The projects page shows tenant-scoped project management. It highlights the operational table, create-project workflow, priority/status metadata, filters, and the limits-aware workspace model used by the Project and Usage services.

### 3. Usage Console

![Usage console](../public/assets/img/cloud-tenants-3.png)

The usage page exposes the tenant's current quota period and consumption state. It shows monthly requests, project and user limits, quota health bars, and traceable usage events that can be correlated back to product activity.

### 4. Billing Console

![Billing console](../public/assets/img/cloud-tenants-4.png)

The billing page presents the current subscription and self-service upgrade paths. Free stays included, while Pro and Enterprise use Stripe Checkout and enforce plan limits aligned with the backend billing and usage rules.

### 5. Stripe Hosted Checkout

![Stripe hosted checkout](../public/assets/img/cloud-tenants-5.png)

Stripe Checkout is intentionally hosted by Stripe rather than embedded in the frontend. CloudTenants creates the checkout session through the Gateway and Billing service, redirects the user to Stripe, and later applies the subscription change when the signed webhook is processed.

## Maintenance Notes

- Keep screenshots in `public/assets/img` so GitHub renders them from Markdown without additional tooling.
- Use stable, descriptive filenames for new images; numbered files are acceptable for ordered product walkthroughs.
- Avoid screenshots that expose real customer data, real Stripe secret values, access tokens, emails from production accounts, or private infrastructure identifiers.
- Refresh this page whenever screenshots are replaced, renamed, or the billing/product flow changes materially.
