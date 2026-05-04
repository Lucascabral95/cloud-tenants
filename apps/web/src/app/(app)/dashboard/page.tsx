"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { MetricCard } from "@/components/layout/metric-card";
import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import { CreateProjectForm } from "@/features/projects/components/create-project-form";
import { useDashboardSummary } from "@/features/dashboard/hooks/use-dashboard-summary";
import { getErrorMessage } from "@/shared/api/errors";
import { formatDateTime, formatPercent } from "@/shared/utils/format";

export default function DashboardPage() {
  const dashboardQuery = useDashboardSummary();
  const summary = dashboardQuery.data;
  const projectUsage = summary?.usage.metrics.find((metric) => metric.metric === "projects");
  const requestsUsage = summary?.usage.metrics.find((metric) => metric.metric === "monthly_requests");

  return (
    <>
      <PageHeader
        title="Tenant operations"
        description="Live workspace activity, plan limits, recent work and critical audit events."
        action={<Badge tone="teal">Live operations</Badge>}
      />

      {dashboardQuery.isLoading ? (
        <div className="flex min-h-96 items-center justify-center">
          <Spinner />
        </div>
      ) : dashboardQuery.isError ? (
        <Alert tone="error">{getErrorMessage(dashboardQuery.error)}</Alert>
      ) : summary ? (
        <div className="grid gap-5">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Active projects" value={String(summary.project_stats.active)} detail="Current workspace" />
            <MetricCard label="At risk" value={String(summary.project_stats.at_risk + summary.project_stats.blocked)} detail="Risk and blockers" />
            <MetricCard
              label="Project quota"
              value={projectUsage ? `${formatPercent(projectUsage.current_usage, projectUsage.limit)}%` : "0%"}
              detail={projectUsage ? `${projectUsage.current_usage} of ${projectUsage.limit}` : "No quota"}
            />
            <MetricCard label="Audit events" value={String(summary.audit_logs.length)} detail="Recent critical actions" />
          </section>

          <section className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-black text-[#10283f]">Workspace health</h2>
                    <p className="mt-1 text-sm text-[#5b6773]">{summary.tenant.name}</p>
                  </div>
                  <Badge tone={summary.tenant.status === "ACTIVE" ? "teal" : "amber"}>{summary.tenant.status}</Badge>
                </div>
              </CardHeader>
              <CardContent className="grid gap-5">
                <div className="grid gap-4 sm:grid-cols-3">
                  <WorkspaceFact label="Owner" value={summary.user.full_name ?? summary.user.email} />
                  <WorkspaceFact label="Slug" value={summary.tenant.slug} />
                  <WorkspaceFact label="Role" value={summary.roles[0] ?? "MEMBER"} />
                </div>
                <QuotaBar label="Projects" current={projectUsage?.current_usage ?? 0} limit={projectUsage?.limit ?? 0} />
                <QuotaBar label="Monthly requests" current={requestsUsage?.current_usage ?? 0} limit={requestsUsage?.limit ?? 0} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-black text-[#10283f]">Operational alerts</h2>
                  <Badge tone={summary.alerts.length > 0 ? "amber" : "teal"}>{summary.alerts.length}</Badge>
                </div>
              </CardHeader>
              <CardContent className="grid gap-3">
                {summary.alerts.length === 0 ? (
                  <EmptyState title="No active alerts" description="Plan limits and project health are currently stable." />
                ) : (
                  summary.alerts.map((alert) => (
                    <div key={alert.code} className="rounded-md border border-[#d8d6cf] bg-[#f7f7f4] p-4">
                      <Badge tone={alert.severity === "CRITICAL" ? "rose" : "amber"}>{alert.severity}</Badge>
                      <p className="mt-3 text-sm font-semibold leading-6 text-[#10283f]">{alert.message}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-4 xl:grid-cols-[0.75fr_1.25fr]">
            <Card>
              <CardHeader>
                <h2 className="text-base font-black text-[#10283f]">Quick create</h2>
              </CardHeader>
              <CardContent>
                <CreateProjectForm compact />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-black text-[#10283f]">Recent projects</h2>
                  <Link
                    className="inline-flex h-10 items-center justify-center rounded-md border border-[#d8d6cf] bg-white px-4 text-sm font-bold text-[#10283f] transition hover:border-[#21384f] hover:bg-[#f7f7f4]"
                    href="/projects"
                  >
                    Open hub
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="grid gap-3">
                {summary.recent_projects.length === 0 ? (
                  <EmptyState title="No projects yet" description="Create a project to start tracking tenant work." />
                ) : (
                  summary.recent_projects.map((project) => (
                    <Link
                      key={project.id}
                      className="rounded-md border border-[#d8d6cf] bg-white p-4 transition hover:border-[#21384f]"
                      href={`/projects?project=${project.id}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="font-black text-[#10283f]">{project.name}</p>
                        <Badge tone={project.health === "BLOCKED" ? "rose" : project.health === "AT_RISK" ? "amber" : "teal"}>{project.health}</Badge>
                      </div>
                      <p className="mt-2 text-sm text-[#5b6773]">{project.description || "No description"}</p>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
          </section>

          <Card>
            <CardHeader>
              <h2 className="text-base font-black text-[#10283f]">Latest audit activity</h2>
            </CardHeader>
            <CardContent className="grid gap-3">
              {summary.audit_logs.length === 0 ? (
                <EmptyState title="No audit events yet" description="Project mutations and critical workspace actions will appear here." />
              ) : (
                summary.audit_logs.map((log) => (
                  <div key={log.id} className="grid gap-2 rounded-md border border-[#d8d6cf] bg-[#fdfdfb] p-4 sm:grid-cols-[1fr_auto]">
                    <div>
                      <p className="font-black text-[#10283f]">{log.action}</p>
                      <p className="mt-1 text-sm text-[#5b6773]">
                        {log.entity_type ?? "workspace"} {log.entity_id ? `- ${log.entity_id}` : ""}
                      </p>
                    </div>
                    <p className="text-sm font-semibold text-[#6a7480]">{formatDateTime(log.created_at)}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </>
  );
}

function WorkspaceFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-[#d8d6cf] bg-[#f7f7f4] p-4">
      <p className="text-xs font-black uppercase tracking-[0.14em] text-[#6a7480]">{label}</p>
      <p className="mt-2 truncate text-sm font-black text-[#10283f]">{value}</p>
    </div>
  );
}

function QuotaBar({ label, current, limit }: { label: string; current: number; limit: number }) {
  const percent = formatPercent(current, limit);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-bold text-[#10283f]">{label}</span>
        <span className="font-semibold text-[#6a7480]">
          {current} / {limit}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[#ebe8df]">
        <div className="h-full rounded-full bg-[#f5a623]" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
