"use client";

import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { formatPercent } from "@/shared/utils/format";
import { useCurrentUsage } from "../hooks/use-current-usage";

export function UsageSummaryPanel() {
  const usageQuery = useCurrentUsage();

  if (usageQuery.isLoading) {
    return (
      <div className="flex min-h-40 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const metrics = usageQuery.data?.metrics ?? [];

  if (metrics.length === 0) {
    return <EmptyState title="No usage reported" description="Usage metrics will appear after workspace activity starts." />;
  }

  return (
    <div className="flex flex-col gap-4">
      {metrics.map((metric) => {
        const percent = formatPercent(metric.current_usage, metric.limit);
        return (
          <div key={metric.metric}>
            <div className="mb-2 flex items-center justify-between gap-4 text-sm">
              <p className="font-medium text-ink">{metric.metric.replaceAll("_", " ")}</p>
              <p className="text-slate-500">
                {metric.current_usage} / {metric.limit}
              </p>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-teal" style={{ width: `${percent}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
