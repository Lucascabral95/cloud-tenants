import { apiFetch } from "@/shared/api/client";

export type PlanCode = "PRO" | "ENTERPRISE";

export type UpgradePlanResponse = {
  saga_id: string;
  status: string;
};

export async function upgradePlan(input: { target_plan_code: PlanCode }) {
  return apiFetch<UpgradePlanResponse>("/api/billing/upgrade", {
    method: "POST",
    body: JSON.stringify(input)
  });
}
