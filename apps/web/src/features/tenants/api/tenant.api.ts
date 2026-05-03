import { apiFetch } from "@/shared/api/client";
import type { Tenant } from "@/features/auth/types";

export async function getCurrentTenant() {
  return apiFetch<Tenant>("/api/tenants/current");
}
