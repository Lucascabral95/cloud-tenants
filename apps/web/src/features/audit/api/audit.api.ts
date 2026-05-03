import { apiFetch } from "@/shared/api/client";
import type { AuditLog } from "@/shared/api/demo-data";

export type AuditLogsResponse = {
  items: AuditLog[];
};

export async function listAuditLogs() {
  return apiFetch<AuditLogsResponse>("/api/audit/logs");
}
