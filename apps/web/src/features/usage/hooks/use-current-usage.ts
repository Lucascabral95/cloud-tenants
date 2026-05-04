"use client";

import { useQuery } from "@tanstack/react-query";
import { getCurrentUsage } from "../api/usage.api";

export function useCurrentUsage() {
  return useQuery({
    queryKey: ["usage"],
    queryFn: ({ signal }) => getCurrentUsage({ signal }),
    staleTime: 20_000
  });
}
