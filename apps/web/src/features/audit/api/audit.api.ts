import { apiFetch } from "@/shared/api/client";

export type AuditLog = {
  id: string;
  tenant_id: string;
  actor_user_id?: string;
  action: string;
  entity_type?: string;
  entity_id?: string;
  metadata?: Record<string, unknown>;
  correlation_id?: string;
  trace_id?: string;
  created_at: string;
};

export type AuditLogsResponse = {
  items: AuditLog[];
};

export async function listAuditLogs() {
  return apiFetch<AuditLogsResponse>("/api/audit/logs");
}
