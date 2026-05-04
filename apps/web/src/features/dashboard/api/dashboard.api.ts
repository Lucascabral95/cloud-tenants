import { apiFetch } from "@/shared/api/client";
import type { AuditLog } from "@/features/audit/api/audit.api";
import type { Project, ProjectStats } from "@/features/projects/api/projects.api";
import type { UsageSummary } from "@/features/usage/api/usage.api";
import type { Session } from "@/features/auth/types";

type RequestOptions = {
  signal?: AbortSignal;
};

export type DashboardAlert = {
  code: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  message: string;
};

export type DashboardSummary = {
  user: Session["user"];
  tenant: Session["tenant"];
  roles: string[];
  project_stats: ProjectStats;
  recent_projects: Project[];
  usage: UsageSummary;
  audit_logs: AuditLog[];
  alerts: DashboardAlert[];
};

export function getDashboardSummary(options?: RequestOptions) {
  return apiFetch<DashboardSummary>("/api/dashboard/summary", {
    signal: options?.signal
  });
}
