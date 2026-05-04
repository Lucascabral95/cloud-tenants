import { apiFetch } from "@/shared/api/client";

export type UsageMetric = {
  metric: string;
  current_usage: number;
  limit: number;
};

export type UsageSummary = {
  tenant_id: string;
  period: string;
  metrics: UsageMetric[];
};

export async function getCurrentUsage() {
  return apiFetch<UsageSummary>("/api/usage/current");
}
