"use client";

import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { getErrorMessage } from "@/shared/api/errors";
import { formatCurrency, formatDateTime, formatInteger } from "@/shared/utils/format";
import type { BillingPlan, UpgradePlanCode } from "../api/billing.api";
import { useBillingInvoices } from "../hooks/use-billing-invoices";
import { useBillingPlans } from "../hooks/use-billing-plans";
import { useBillingSummary } from "../hooks/use-billing-summary";
import { useUpgradePlan } from "../hooks/use-upgrade-plan";

export function PlanUpgradePanel() {
  const [checkoutStatus, setCheckoutStatus] = useState<string | null>(null);
  const summaryQuery = useBillingSummary();
  const plansQuery = useBillingPlans();
  const invoicesQuery = useBillingInvoices();
  const upgrade = useUpgradePlan();

  useEffect(() => {
    setCheckoutStatus(new URLSearchParams(window.location.search).get("checkout"));
  }, []);

  if ((summaryQuery.isLoading || plansQuery.isLoading || invoicesQuery.isLoading) && !summaryQuery.data) {
    return (
      <div className="flex min-h-40 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (summaryQuery.isError) {
    return <Alert tone="error">{getErrorMessage(summaryQuery.error)}</Alert>;
  }

  if (plansQuery.isError) {
    return <Alert tone="error">{getErrorMessage(plansQuery.error)}</Alert>;
  }

  if (invoicesQuery.isError) {
    return <Alert tone="error">{getErrorMessage(invoicesQuery.error)}</Alert>;
  }

  const rawSummary = summaryQuery.data;
  const currentPlan = rawSummary?.currentPlan ? normalizePlanForDisplay(rawSummary.currentPlan) : null;
  const summary = rawSummary
    ? {
        ...rawSummary,
        currentPlan
      }
    : null;
  const plans = (plansQuery.data?.items ?? []).map(normalizePlanForDisplay);
  const invoices = invoicesQuery.data?.items ?? summary?.latestInvoices ?? [];
  const currentPlanCode = currentPlan?.code ?? summary?.subscription?.planCode ?? null;
  const canManageBilling = Boolean(summary?.subscription?.stripeCustomerId);

  return (
    <div className="flex flex-col gap-4">
      {upgrade.error ? <Alert tone="error">{upgrade.error}</Alert> : null}
      {upgrade.isSuccess && upgrade.result ? (
        <Alert tone="success">
          Redirecting to Stripe Checkout for {upgrade.result.targetPlanCode}.
        </Alert>
      ) : null}
      {checkoutStatus === "success" ? (
        <Alert tone="success">Stripe confirmed the checkout. Billing will refresh after the webhook updates the subscription.</Alert>
      ) : null}
      {checkoutStatus === "cancel" ? (
        <Alert>Stripe checkout was cancelled. Your current plan was not changed.</Alert>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
        <Card>
          <CardContent className="grid gap-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-[#6a7480]">Current subscription</p>
                <h2 className="mt-2 text-2xl font-black tracking-tight text-[#10283f]">
                  {summary?.currentPlan?.name ?? "No active plan"}
                </h2>
                <p className="mt-2 text-sm text-[#5b6773]">
                  {summary?.currentPlan?.description ?? "Billing data will appear once a subscription is available."}
                </p>
              </div>
              <Badge tone="teal">{summary?.subscription?.status ?? "INACTIVE"}</Badge>
            </div>
            {canManageBilling ? (
              <div>
                <Button variant="secondary" isLoading={upgrade.isSubmitting} onClick={upgrade.openPortal}>
                  Manage billing
                </Button>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-3">
              <BillingFact
                label="Cycle"
                value={summary?.subscription?.billingCycle ?? "N/A"}
                helper="Billing cadence applied to the tenant."
              />
              <BillingFact
                label="Renews"
                value={summary?.subscription?.currentPeriodEnd ? formatDateTime(summary.subscription.currentPeriodEnd) : "N/A"}
                helper="Current plan period end."
              />
              <BillingFact
                label="Amount"
                value={
                  summary?.currentPlan
                    ? summary.currentPlan.monthlyAmountCents > 0
                      ? formatCurrency(summary.currentPlan.monthlyAmountCents, summary.currentPlan.currency)
                      : summary.currentPlan.isCustomizable
                        ? "Custom"
                        : "Included"
                    : "N/A"
                }
                helper="Monthly recurring charge."
              />
            </div>

            {summary?.currentPlan ? (
              <div className="grid gap-3">
                {summary.currentPlan.limits.map((limit) => (
                  <div key={limit.metric} className="flex items-center justify-between gap-4 rounded-md border border-[#d8d6cf] bg-[#f7f7f4] px-4 py-3">
                    <span className="text-sm font-bold capitalize text-[#10283f]">{limit.metric.replaceAll("_", " ")}</span>
                    <span className="text-sm font-semibold text-[#5b6773]">
                      {limit.isUnlimited ? "Unlimited" : formatInteger(limit.limitValue)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No active subscription" description="The tenant does not have an active billing record yet." />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="grid gap-4">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-[#6a7480]">Available plans</p>
              <h2 className="mt-2 text-lg font-black text-[#10283f]">Capacity and upgrade paths</h2>
            </div>

            {plans.map((plan) => (
              <PlanCard
                key={plan.code}
                plan={plan}
                isCurrent={plan.code === currentPlanCode}
                isSubmitting={upgrade.isSubmitting}
                onUpgrade={upgrade.upgradeTo}
              />
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="grid gap-4">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em] text-[#6a7480]">Recent invoices</p>
            <h2 className="mt-2 text-lg font-black text-[#10283f]">Billing history</h2>
          </div>

          {invoices.length === 0 ? (
            <EmptyState title="No invoices yet" description="Paid plan changes will create invoices and payment history here." />
          ) : (
            <div className="grid gap-3">
              {invoices.map((invoice) => (
                <div key={invoice.id} className="grid gap-2 rounded-md border border-[#d8d6cf] bg-[#fdfdfb] p-4 sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-4">
                  <div>
                    <p className="font-black text-[#10283f]">{invoice.number}</p>
                    <p className="mt-1 text-sm text-[#5b6773]">Issued {formatDateTime(invoice.issuedAt)}</p>
                  </div>
                  <Badge tone={invoice.status === "PAID" ? "teal" : invoice.status === "PAYMENT_FAILED" ? "rose" : "amber"}>
                    {invoice.status}
                  </Badge>
                  <p className="text-sm font-bold text-[#10283f]">{formatCurrency(invoice.totalCents, invoice.currency)}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function BillingFact({
  label,
  value,
  helper
}: {
  label: string;
  value: string;
  helper: string;
}) {
  return (
    <div className="rounded-md border border-[#d8d6cf] bg-[#f7f7f4] p-4">
      <p className="text-xs font-black uppercase tracking-[0.16em] text-[#6a7480]">{label}</p>
      <p className="mt-3 text-lg font-black text-[#10283f]">{value}</p>
      <p className="mt-2 text-sm text-[#5b6773]">{helper}</p>
    </div>
  );
}

function PlanCard({
  plan,
  isCurrent,
  isSubmitting,
  onUpgrade
}: {
  plan: BillingPlan;
  isCurrent: boolean;
  isSubmitting: boolean;
  onUpgrade: (planCode: UpgradePlanCode) => void;
}) {
  return (
    <div className="rounded-md border border-[#d8d6cf] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-lg font-black text-[#10283f]">{plan.name}</p>
            {isCurrent ? <Badge tone="teal">Current</Badge> : null}
          </div>
          <p className="mt-2 text-sm leading-6 text-[#5b6773]">{plan.description}</p>
        </div>
        <p className="text-sm font-black uppercase tracking-[0.16em] text-[#10283f]">
          {plan.monthlyAmountCents > 0 ? formatCurrency(plan.monthlyAmountCents, plan.currency) : plan.isCustomizable ? "Custom" : "Included"}
        </p>
      </div>

      <div className="mt-4 grid gap-2">
        {plan.limits.map((limit) => (
          <div key={limit.metric} className="flex items-center justify-between gap-3 text-sm">
            <span className="capitalize text-[#5b6773]">{limit.metric.replaceAll("_", " ")}</span>
            <span className="font-bold text-[#10283f]">{limit.isUnlimited ? "Unlimited" : formatInteger(limit.limitValue)}</span>
          </div>
        ))}
      </div>

      <div className="mt-5">
        {plan.code === "FREE" ? (
          <Button className="w-full" disabled variant="secondary">
            Included
          </Button>
        ) : (
          <Button
            className="w-full"
            disabled={isCurrent}
            isLoading={isSubmitting}
            variant={plan.code === "ENTERPRISE" ? "secondary" : "primary"}
            onClick={() => onUpgrade(plan.code === "ENTERPRISE" ? "ENTERPRISE" : "PRO")}
          >
            {isCurrent ? "Current plan" : `Continue to Stripe`}
          </Button>
        )}
      </div>
    </div>
  );
}

const DISPLAY_PLAN_OVERRIDES: Record<UpgradePlanCode | "FREE", { monthlyAmountCents: number; maxProjects: number; maxUsers: number; monthlyRequests: number }> = {
  FREE: {
    monthlyAmountCents: 0,
    maxProjects: 3,
    maxUsers: 3,
    monthlyRequests: 1000
  },
  PRO: {
    monthlyAmountCents: 2000,
    maxProjects: 30,
    maxUsers: 10,
    monthlyRequests: 50000
  },
  ENTERPRISE: {
    monthlyAmountCents: 5000,
    maxProjects: 100,
    maxUsers: 50,
    monthlyRequests: 250000
  }
};

function normalizePlanForDisplay(plan: BillingPlan): BillingPlan {
  const overrides = DISPLAY_PLAN_OVERRIDES[plan.code];
  const limitOverrides: Record<string, number> = {
    projects: overrides.maxProjects,
    users: overrides.maxUsers,
    monthly_requests: overrides.monthlyRequests
  };

  return {
    ...plan,
    isCustomizable: false,
    monthlyAmountCents: overrides.monthlyAmountCents,
    maxProjects: overrides.maxProjects,
    maxUsers: overrides.maxUsers,
    monthlyRequests: overrides.monthlyRequests,
    limits: plan.limits.map((limit) => ({
      ...limit,
      limitValue: limitOverrides[limit.metric] ?? limit.limitValue,
      isUnlimited: false
    }))
  };
}
