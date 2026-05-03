import { apiFetch } from "@/shared/api/client";
import type { UsageSummary } from "@/shared/api/demo-data";

export async function getCurrentUsage() {
  return apiFetch<UsageSummary>("/api/usage/current");
}
