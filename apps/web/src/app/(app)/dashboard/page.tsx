"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { MetricCard } from "@/components/layout/metric-card";
import { PageHeader } from "@/components/layout/page-header";
import { useAuditLogs } from "@/features/audit/hooks/use-audit-logs";
import { useProjects } from "@/features/projects/hooks/use-projects";
import { useCurrentUsage } from "@/features/usage/hooks/use-current-usage";
import { useSessionStore } from "@/shared/store/session.store";
import { formatPercent } from "@/shared/utils/format";

export default function DashboardPage() {
  const session = useSessionStore((state) => state.session);
  const projectsQuery = useProjects();
  const usageQuery = useCurrentUsage();
  const auditQuery = useAuditLogs();

  const projects = projectsQuery.data?.items ?? [];
  const usageMetrics = usageQuery.data?.metrics ?? [];
  const auditLogs = auditQuery.data?.items ?? [];
  const requestMetric = usageMetrics.find((metric) => metric.metric === "monthly_requests");

  return (
    <>
      <PageHeader
        title="Tenant operations"
        description="Workspace activity, plan health, usage limits and critical events."
        action={<Badge tone={session?.source === "demo" ? "amber" : "teal"}>{session?.source === "demo" ? "Demo fallback" : "API connected"}</Badge>}
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Projects" value={String(projects.length)} detail="Current workspace" />
        <MetricCard label="Roles" value={String(session?.roles.length ?? 0)} detail={session?.roles.join(", ") ?? "No roles"} />
        <MetricCard
          label="Monthly requests"
          value={requestMetric ? `${formatPercent(requestMetric.current_usage, requestMetric.limit)}%` : "0%"}
          detail={requestMetric ? `${requestMetric.current_usage} of ${requestMetric.limit}` : "No usage"}
        />
        <MetricCard label="Audit events" value={String(auditLogs.length)} detail="Recent critical actions" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.3fr_0.7fr]">
        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-ink">Workspace</h2>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-sm text-slate-500">Tenant</p>
              <p className="mt-1 font-medium text-ink">{session?.tenant.name ?? "Workspace"}</p>
            </div>
            <div>
              <p className="text-sm text-slate-500">Status</p>
              <p className="mt-1 font-medium text-ink">{session?.tenant.status ?? "UNKNOWN"}</p>
            </div>
            <div>
              <p className="text-sm text-slate-500">Owner</p>
              <p className="mt-1 font-medium text-ink">{session?.user.full_name ?? session?.user.email ?? "User"}</p>
            </div>
            <div>
              <p className="text-sm text-slate-500">Slug</p>
              <p className="mt-1 font-medium text-ink">{session?.tenant.slug ?? "workspace"}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-ink">Plan</h2>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-600">Current plan</p>
              <Badge tone="teal">FREE</Badge>
            </div>
            <p className="mt-4 text-sm leading-6 text-slate-600">3 projects, 3 users and 1,000 monthly requests.</p>
          </CardContent>
        </Card>
      </section>
    </>
  );
}
