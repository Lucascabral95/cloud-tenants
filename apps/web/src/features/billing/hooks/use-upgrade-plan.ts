"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiRequestError } from "@/shared/api/client";
import { getErrorMessage } from "@/shared/api/errors";
import { createCheckoutSession, createPortalSession, type UpgradePlanCode } from "../api/billing.api";

export function useUpgradePlan() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: createCheckoutSession,
    onMutate: () => setError(null),
    onSuccess: async (result) => {
      if (!isStripeCheckoutUrl(result.checkoutUrl)) {
        console.warn(
          `[billing.checkout] request failed message=invalid-checkout-url checkout_url=${result.checkoutUrl}`
        );
        setError("Could not start Stripe Checkout.");
        return;
      }

      await queryClient.invalidateQueries({ queryKey: ["billing-summary"] });
      await queryClient.invalidateQueries({ queryKey: ["billing-plans"] });
      await queryClient.invalidateQueries({ queryKey: ["billing-invoices"] });
      await queryClient.invalidateQueries({ queryKey: ["usage"] });
      await queryClient.invalidateQueries({ queryKey: ["usage-events"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
      await queryClient.invalidateQueries({ queryKey: ["tenant"] });
      window.location.assign(result.checkoutUrl);
    },
    onError: (mutationError) => {
      if (mutationError instanceof ApiRequestError) {
        console.warn(
          `[billing.checkout] request failed status=${mutationError.status} code=${mutationError.code} correlation_id=${mutationError.correlationId ?? "n/a"} message=${mutationError.message}`
        );
      } else if (mutationError instanceof Error) {
        console.warn(`[billing.checkout] request failed message=${mutationError.message}`);
      } else {
        console.warn("[billing.checkout] request failed message=unknown-error");
      }
      setError(getErrorMessage(mutationError));
    }
  });

  const portalMutation = useMutation({
    mutationFn: createPortalSession,
    onMutate: () => setError(null),
    onSuccess: (result) => window.location.assign(result.portalUrl),
    onError: (mutationError) => {
      if (mutationError instanceof ApiRequestError) {
        console.warn(
          `[billing.portal] request failed status=${mutationError.status} code=${mutationError.code} correlation_id=${mutationError.correlationId ?? "n/a"} message=${mutationError.message}`
        );
      }
      setError(getErrorMessage(mutationError));
    }
  });

  return {
    error,
    isSubmitting: mutation.isPending || portalMutation.isPending,
    isSuccess: mutation.isSuccess,
    result: mutation.data ?? null,
    upgradeTo: (target_plan_code: UpgradePlanCode) => mutation.mutate({ target_plan_code }),
    openPortal: () => portalMutation.mutate()
  };
}

export function isStripeCheckoutUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "checkout.stripe.com";
  } catch {
    return false;
  }
}
