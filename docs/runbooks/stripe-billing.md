# Stripe Billing Setup

CloudTenants uses Stripe Checkout for paid monthly subscriptions. `FREE` is created internally and does not call Stripe.

## Stripe Dashboard

Create these products and recurring monthly prices in test mode first:

- `CloudTenants Pro`: `2000` cents, USD, monthly.
- `CloudTenants Enterprise`: `5000` cents, USD, monthly.

Enable Customer Portal for payment method changes, invoice access, and cancellation.

## Required Variables

Backend-only values:

```env
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRO_PRICE_ID=price_...
STRIPE_ENTERPRISE_PRICE_ID=price_...
STRIPE_SUCCESS_URL=http://localhost:3000/billing?checkout=success
STRIPE_CANCEL_URL=http://localhost:3000/billing?checkout=cancel
STRIPE_PORTAL_RETURN_URL=http://localhost:3000/billing
```

Do not expose `STRIPE_SECRET_KEY` or `STRIPE_WEBHOOK_SECRET` to the frontend.

## Local Webhooks

Use Stripe CLI:

```powershell
stripe login
stripe listen --forward-to localhost:8080/api/v1/billing/stripe/webhook
```

Copy the printed `whsec_...` value into `STRIPE_WEBHOOK_SECRET`.

## AWS

Set the same Stripe values in `infra/terraform/envs/dev/terraform.tfvars` or through `TF_VAR_...` environment variables. Terraform stores them in Secrets Manager for `billing-service`.
