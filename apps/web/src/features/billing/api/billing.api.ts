import { apiFetch } from "@/shared/api/client";

export type PlanCode = "FREE" | "PRO" | "ENTERPRISE";
export type UpgradePlanCode = Exclude<PlanCode, "FREE">;

export type BillingPlanLimit = {
  metric: string;
  limitValue: number;
  isUnlimited: boolean;
};

export type BillingPlanFeature = {
  key: string;
  value: Record<string, unknown>;
};

export type BillingPlan = {
  id: string;
  code: PlanCode;
  name: string;
  description: string | null;
  isActive: boolean;
  isCustomizable: boolean;
  maxProjects: number;
  maxUsers: number;
  monthlyRequests: number;
  monthlyAmountCents: number;
  currency: string;
  limits: BillingPlanLimit[];
  features: BillingPlanFeature[];
};

export type BillingSubscription = {
  id: string;
  tenantId: string;
  planCode: PlanCode;
  status: string;
  billingCycle: string;
  startsAt: string;
  trialEndsAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  stripePriceId: string | null;
  stripeCheckoutSessionId: string | null;
  createdAt: string;
  updatedAt: string;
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
  issuedAt: string;
  dueAt: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BillingSummary = {
  tenantId: string;
  subscription: BillingSubscription | null;
  currentPlan: BillingPlan | null;
  latestInvoices: BillingInvoice[];
};

export type BillingPlansResponse = {
  items: BillingPlan[];
};

export type BillingInvoicesResponse = {
  items: BillingInvoice[];
};

export type UpgradePlanResponse = {
  subscriptionId: string;
  oldPlanCode: PlanCode;
  newPlanCode: PlanCode;
  status: string;
  invoiceId: string | null;
  billedAmountCents: number;
};

export type CheckoutSessionResponse = {
  checkoutUrl: string;
  checkoutSessionId: string;
  targetPlanCode: UpgradePlanCode;
  status: "CHECKOUT_REQUIRED";
};

export type PortalSessionResponse = {
  portalUrl: string;
};

export async function getBillingSummary() {
  return apiFetch<BillingSummary>("/api/billing/summary");
}

export async function getBillingPlans() {
  return apiFetch<BillingPlansResponse>("/api/billing/plans");
}

export async function getBillingInvoices() {
  return apiFetch<BillingInvoicesResponse>("/api/billing/invoices");
}

export async function upgradePlan(input: { target_plan_code: UpgradePlanCode }) {
  return apiFetch<UpgradePlanResponse>("/api/billing/upgrade", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export async function createCheckoutSession(input: { target_plan_code: UpgradePlanCode }) {
  return apiFetch<CheckoutSessionResponse>("/api/billing/checkout", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export async function createPortalSession() {
  return apiFetch<PortalSessionResponse>("/api/billing/portal", {
    method: "POST"
  });
}
