"use client";

import { useQuery } from "@tanstack/react-query";
import { getBillingInvoices } from "../api/billing.api";

export function useBillingInvoices() {
  return useQuery({
    queryKey: ["billing-invoices"],
    queryFn: getBillingInvoices
  });
}
