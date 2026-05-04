"use client";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { getErrorMessage } from "@/shared/api/errors";
import { formatDateTime, formatInteger, formatMonthPeriod, formatPercent, formatUsageEventSource } from "@/shared/utils/format";
import { useUsageEvents } from "../hooks/use-usage-events";
import { useCurrentUsage } from "../hooks/use-current-usage";

export function UsageSummaryPanel() {
  const usageQuery = useCurrentUsage();
  const eventsQuery = useUsageEvents();

  if (usageQuery.isLoading && !usageQuery.data) {
    return (
      <div className="flex min-h-40 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (usageQuery.isError) {
    return <Alert tone="error">{getErrorMessage(usageQuery.error)}</Alert>;
  }

  const summary = usageQuery.data;
  if (!summary) {
    return <EmptyState title="Usage unavailable" description="The workspace usage summary could not be loaded." />;
  }

  const metrics = summary.metrics ?? [];
  if (metrics.length === 0) {
    return <EmptyState title="No usage reported" description="Usage metrics will appear after workspace activity starts." />;
  }

  const requestsMetric = metrics.find((metric) => metric.metric === "monthly_requests");
  const projectsMetric = metrics.find((metric) => metric.metric === "projects");
  const usersMetric = metrics.find((metric) => metric.metric === "users");

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        <Card>
          <CardContent className="grid gap-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-[#6a7480]">Current period</p>
                <h2 className="mt-2 text-2xl font-black tracking-tight text-[#10283f]">{formatMonthPeriod(summary.period)}</h2>
                <p className="mt-2 text-sm text-[#5b6773]">Quota reset: {formatDateTime(summary.reset_at)}</p>
              </div>
              <Badge tone="teal">Live metering</Badge>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <UsageSnapshot
                label="Monthly requests"
                metric={requestsMetric}
                detail="Counted on dashboard, projects and audit endpoints."
              />
              <UsageSnapshot label="Projects" metric={projectsMetric} detail="Active projects that consume plan capacity." />
              <UsageSnapshot label="Users" metric={usersMetric} detail="Reserved for member growth and permissions." />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="grid gap-4">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-[#6a7480]">Quota health</p>
              <h2 className="mt-2 text-lg font-black text-[#10283f]">Limits by metric</h2>
            </div>

            {metrics.map((metric) => (
              <UsageBar key={metric.metric} metric={metric} />
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="grid gap-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-[#6a7480]">Recent usage events</p>
              <h2 className="mt-2 text-lg font-black text-[#10283f]">Consumption timeline</h2>
            </div>
            {eventsQuery.isFetching ? <Badge tone="amber">Refreshing</Badge> : <Badge tone="slate">Traceable</Badge>}
          </div>

          {eventsQuery.isLoading && !eventsQuery.data ? (
            <div className="flex min-h-32 items-center justify-center">
              <Spinner />
            </div>
          ) : eventsQuery.isError ? (
            <Alert tone="error">{getErrorMessage(eventsQuery.error)}</Alert>
          ) : (eventsQuery.data?.items.length ?? 0) === 0 ? (
            <EmptyState title="No events yet" description="Events will appear as the tenant uses workspace endpoints." />
          ) : (
            <div className="grid gap-3">
              {eventsQuery.data?.items.map((event) => (
                <UsageEventItem key={event.id} event={event} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function UsageSnapshot({
  label,
  metric,
  detail
}: {
  label: string;
  metric?: {
    current_usage: number;
    limit: number;
    is_unlimited: boolean;
  };
  detail: string;
}) {
  return (
    <div className="rounded-md border border-[#d8d6cf] bg-[#f7f7f4] p-4">
      <p className="text-xs font-black uppercase tracking-[0.16em] text-[#6a7480]">{label}</p>
      <p className="mt-3 text-2xl font-black text-[#10283f]">{metric ? formatInteger(metric.current_usage) : "0"}</p>
      <p className="mt-2 text-sm text-[#5b6773]">
        {metric ? describeLimit(metric.current_usage, metric.limit, metric.is_unlimited) : detail}
      </p>
    </div>
  );
}

function UsageBar({
  metric
}: {
  metric: {
    metric: string;
    current_usage: number;
    limit: number;
    is_unlimited: boolean;
  };
}) {
  const percent = metric.is_unlimited ? 0 : formatPercent(metric.current_usage, metric.limit);
  const tone =
    metric.is_unlimited || percent < 80 ? "bg-[#10283f]" : percent < 100 ? "bg-[#f5a623]" : "bg-rose-600";

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-4 text-sm">
        <p className="font-bold capitalize text-[#10283f]">{metric.metric.replaceAll("_", " ")}</p>
        <p className="font-semibold text-[#6a7480]">{describeLimit(metric.current_usage, metric.limit, metric.is_unlimited)}</p>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[#ebe8df]">
        <div className={`h-full rounded-full ${tone}`} style={{ width: metric.is_unlimited ? "28%" : `${percent}%` }} />
      </div>
    </div>
  );
}

function describeLimit(current: number, limit: number, isUnlimited: boolean) {
  if (isUnlimited) {
    return `${formatInteger(current)} used - unlimited`;
  }

  return `${formatInteger(current)} / ${formatInteger(limit)}`;
}

function UsageEventItem({
  event
}: {
  event: {
    id: string;
    metric: string;
    delta: number;
    source: string;
    occurrences: number;
    occurred_at: string;
  };
}) {
  const presentation = formatUsageEventSource(event.source);

  return (
    <div className="rounded-md border border-[#d8d6cf] bg-[#fdfdfb] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="slate">{presentation.surface}</Badge>
            <ActionPill action={presentation.action} />
            <Badge tone={event.delta > 0 ? "amber" : "teal"}>
              {event.delta > 0 ? `+${formatInteger(event.delta)}` : formatInteger(event.delta)} {event.metric.replaceAll("_", " ")}
            </Badge>
            {event.occurrences > 1 ? <Badge tone="slate">{formatInteger(event.occurrences)} requests</Badge> : null}
          </div>
          <p className="mt-3 text-sm font-black text-[#10283f]">{presentation.title}</p>
          <p className="mt-1 text-sm text-[#5b6773]">{presentation.detail}</p>
        </div>
        <p className="shrink-0 text-sm font-semibold text-[#6a7480]">{formatDateTime(event.occurred_at)}</p>
      </div>
    </div>
  );
}

function ActionPill({ action }: { action: string }) {
  const tone =
    action === "Viewed"
      ? "slate"
      : action === "Created" || action === "Restored"
        ? "teal"
        : action === "Updated" || action === "Archived"
          ? "amber"
          : "rose";

  return <Badge tone={tone}>{action}</Badge>;
}
