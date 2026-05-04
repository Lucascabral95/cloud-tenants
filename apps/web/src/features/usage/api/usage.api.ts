import { apiFetch } from "@/shared/api/client";

type RequestOptions = {
  signal?: AbortSignal;
};

export type UsageMetric = {
  metric: string;
  current_usage: number;
  limit: number;
  is_unlimited: boolean;
};

export type UsageSummary = {
  tenant_id: string;
  period: string;
  reset_at: string;
  metrics: UsageMetric[];
};

export type UsageEvent = {
  id: string;
  tenant_id: string;
  metric: string;
  period: string;
  delta: number;
  source: string;
  source_id?: string;
  occurrences: number;
  occurred_at: string;
};

export type UsageEventsResponse = {
  items: UsageEvent[];
};

export async function getCurrentUsage(options?: RequestOptions) {
  return apiFetch<UsageSummary>("/api/usage/current", {
    signal: options?.signal
  });
}

export async function getUsageEvents(metric?: string, options?: RequestOptions) {
  const query = metric ? `?metric=${encodeURIComponent(metric)}` : "";
  return apiFetch<UsageEventsResponse>(`/api/usage/events${query}`, {
    signal: options?.signal
  });
}
