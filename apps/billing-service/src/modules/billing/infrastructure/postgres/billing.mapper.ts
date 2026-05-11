export type PlanRow = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  is_customizable: boolean;
  max_projects: number;
  max_users: number;
  monthly_requests: number;
  monthly_amount_cents: number;
  currency: string;
  created_at: Date;
  updated_at: Date;
};

export type PlanLimitRow = {
  plan_code: string;
  metric: string;
  limit_value: number | string;
  is_unlimited: boolean;
};

export type PlanFeatureRow = {
  plan_code: string;
  feature_key: string;
  feature_value: Record<string, unknown>;
};

export type SubscriptionRow = {
  id: string;
  tenant_id: string;
  plan_code: string;
  status: string;
  billing_cycle: string;
  starts_at: Date;
  trial_ends_at: Date | null;
  current_period_start: Date | null;
  current_period_end: Date | null;
  cancelled_at: Date | null;
  cancellation_reason: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  stripe_price_id: string | null;
  stripe_checkout_session_id: string | null;
  created_at: Date;
  updated_at: Date;
};

export type InvoiceRow = {
  id: string;
  tenant_id: string;
  subscription_id: string | null;
  number: string;
  currency: string;
  status: string;
  amount_cents: number;
  subtotal_cents: number;
  tax_cents: number;
  total_cents: number;
  issued_at: Date;
  due_at: Date | null;
  paid_at: Date | null;
  provider_invoice_id: string | null;
  created_at: Date;
  updated_at: Date;
};

export type PaymentRow = {
  id: string;
  tenant_id: string;
  invoice_id: string;
  provider: string;
  amount_cents: number;
  currency: string;
  status: string;
  captured_at: Date | null;
  refunded_at: Date | null;
  provider_payment_id: string | null;
  created_at: Date;
  updated_at: Date;
};

export type WebhookEventRow = {
  id: string;
  provider: string;
  external_id: string;
  event_type: string;
  status: string;
  processed_at: Date | null;
  created_at: Date;
};

export type IdempotencyKeyRow = {
  operation: string;
  key: string;
  request_hash: string;
  response_payload: unknown;
  status: string;
  expires_at: Date;
  created_at: Date;
  updated_at: Date;
};

export type BillingPlan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
  isCustomizable: boolean;
  maxProjects: number;
  maxUsers: number;
  monthlyRequests: number;
  monthlyAmountCents: number;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
};

export type BillingPlanLimit = {
  metric: string;
  limitValue: number;
  isUnlimited: boolean;
};

export type BillingPlanFeature = {
  key: string;
  value: Record<string, unknown>;
};

export type BillingSubscription = {
  id: string;
  tenantId: string;
  planCode: string;
  status: string;
  billingCycle: string;
  startsAt: Date;
  trialEndsAt: Date | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  stripePriceId: string | null;
  stripeCheckoutSessionId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type BillingInvoice = {
  id: string;
  tenantId: string;
  subscriptionId: string | null;
  number: string;
  currency: string;
  status: string;
  amountCents: number;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  issuedAt: Date;
  dueAt: Date | null;
  paidAt: Date | null;
  providerInvoiceId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type BillingPayment = {
  id: string;
  tenantId: string;
  invoiceId: string;
  provider: string;
  amountCents: number;
  currency: string;
  status: string;
  capturedAt: Date | null;
  refundedAt: Date | null;
  providerPaymentId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type BillingWebhookEvent = {
  id: string;
  provider: string;
  externalId: string;
  eventType: string;
  status: string;
  processedAt: Date | null;
  createdAt: Date;
};

export type BillingIdempotencyRecord = {
  operation: string;
  key: string;
  requestHash: string;
  responsePayload: unknown;
  status: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

export function mapPlanRow(row: PlanRow): BillingPlan {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    isActive: row.is_active,
    isCustomizable: row.is_customizable,
    maxProjects: row.max_projects,
    maxUsers: row.max_users,
    monthlyRequests: row.monthly_requests,
    monthlyAmountCents: row.monthly_amount_cents,
    currency: row.currency,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapPlanLimitRow(row: PlanLimitRow): BillingPlanLimit {
  return {
    metric: row.metric,
    limitValue: Number(row.limit_value),
    isUnlimited: row.is_unlimited
  };
}

export function mapPlanFeatureRow(row: PlanFeatureRow): BillingPlanFeature {
  return {
    key: row.feature_key,
    value: row.feature_value ?? {}
  };
}

export function mapSubscriptionRow(row: SubscriptionRow): BillingSubscription {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    planCode: row.plan_code,
    status: row.status,
    billingCycle: row.billing_cycle,
    startsAt: row.starts_at,
    trialEndsAt: row.trial_ends_at,
    currentPeriodStart: row.current_period_start,
    currentPeriodEnd: row.current_period_end,
    cancelledAt: row.cancelled_at,
    cancellationReason: row.cancellation_reason,
    stripeCustomerId: row.stripe_customer_id,
    stripeSubscriptionId: row.stripe_subscription_id,
    stripePriceId: row.stripe_price_id,
    stripeCheckoutSessionId: row.stripe_checkout_session_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapInvoiceRow(row: InvoiceRow): BillingInvoice {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    subscriptionId: row.subscription_id,
    number: row.number,
    currency: row.currency,
    status: row.status,
    amountCents: row.amount_cents,
    subtotalCents: row.subtotal_cents,
    taxCents: row.tax_cents,
    totalCents: row.total_cents,
    issuedAt: row.issued_at,
    dueAt: row.due_at,
    paidAt: row.paid_at,
    providerInvoiceId: row.provider_invoice_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapPaymentRow(row: PaymentRow): BillingPayment {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    invoiceId: row.invoice_id,
    provider: row.provider,
    amountCents: row.amount_cents,
    currency: row.currency,
    status: row.status,
    capturedAt: row.captured_at,
    refundedAt: row.refunded_at,
    providerPaymentId: row.provider_payment_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapWebhookEventRow(row: WebhookEventRow): BillingWebhookEvent {
  return {
    id: row.id,
    provider: row.provider,
    externalId: row.external_id,
    eventType: row.event_type,
    status: row.status,
    processedAt: row.processed_at,
    createdAt: row.created_at
  };
}

export function mapIdempotencyKeyRow(row: IdempotencyKeyRow): BillingIdempotencyRecord {
  return {
    operation: row.operation,
    key: row.key,
    requestHash: row.request_hash,
    responsePayload: row.response_payload,
    status: row.status,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
