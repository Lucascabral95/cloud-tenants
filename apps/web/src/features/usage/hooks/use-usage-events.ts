"use client";

import { useQuery } from "@tanstack/react-query";
import { getUsageEvents } from "../api/usage.api";

export function useUsageEvents(metric?: string) {
  return useQuery({
    queryKey: ["usage-events", metric ?? "all"],
    queryFn: ({ signal }) => getUsageEvents(metric, { signal }),
    staleTime: 15_000
  });
}
