"use client";

import { useQuery } from "@tanstack/react-query";
import { getCurrentTenant } from "../api/tenant.api";

export function useCurrentTenant() {
  return useQuery({
    queryKey: ["tenant"],
    queryFn: getCurrentTenant
  });
}
