"use client";

import { useQuery } from "@tanstack/react-query";
import { getBillingPlans } from "../api/billing.api";

export function useBillingPlans() {
  return useQuery({
    queryKey: ["billing-plans"],
    queryFn: getBillingPlans
  });
}
