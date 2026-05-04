"use client";

import { useQuery } from "@tanstack/react-query";
import { getBillingSummary } from "../api/billing.api";

export function useBillingSummary() {
  return useQuery({
    queryKey: ["billing-summary"],
    queryFn: getBillingSummary
  });
}
