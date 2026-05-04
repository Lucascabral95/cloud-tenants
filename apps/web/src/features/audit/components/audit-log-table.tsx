"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/shared/utils/format";
import type { AuditLog } from "../api/audit.api";

type AuditLogTableProps = {
  logs: AuditLog[];
  hasMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  onSelectLog: (log: AuditLog) => void;
};

export function AuditLogTable({ logs, hasMore, isLoadingMore, onLoadMore, onSelectLog }: AuditLogTableProps) {
  return (
    <div className="grid gap-4">
      <div className="overflow-x-auto rounded-md border border-[#d8d6cf]">
        <table className="min-w-[980px] w-full border-collapse bg-white text-sm">
          <thead className="bg-[#f7f7f4] text-left text-[#5b6773]">
            <tr>
              <th className="px-4 py-3 font-bold">Event</th>
              <th className="px-4 py-3 font-bold">Entity</th>
              <th className="px-4 py-3 font-bold">Actor</th>
              <th className="px-4 py-3 font-bold">Source</th>
              <th className="px-4 py-3 font-bold">Correlation</th>
              <th className="px-4 py-3 font-bold">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e4e1d8]">
            {logs.map((log) => (
              <tr key={log.id} className="cursor-pointer transition hover:bg-[#faf9f6]" onClick={() => onSelectLog(log)}>
                <td className="px-4 py-3">
                  <div className="grid gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="teal">{formatAuditLabel(log.action)}</Badge>
                      <span className="text-xs font-semibold text-[#6a7480]">v{log.schema_version}</span>
                    </div>
                    <p className="text-xs leading-5 text-[#6a7480]">{describeMetadata(log)}</p>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="grid gap-1">
                    <p className="font-semibold text-[#10283f]">{formatAuditLabel(log.entity_type ?? "system")}</p>
                    <p className="text-xs text-[#6a7480]">{log.entity_id || "Not applicable"}</p>
                  </div>
                </td>
                <td className="px-4 py-3 text-[#5b6773]">{log.actor_user_id ? shortId(log.actor_user_id) : "System"}</td>
                <td className="px-4 py-3">
                  <Badge tone="slate">{formatAuditLabel(log.ingestion_source)}</Badge>
                </td>
                <td className="px-4 py-3 text-[#5b6773]">{log.correlation_id ? shortId(log.correlation_id) : "Not available"}</td>
                <td className="px-4 py-3 text-[#5b6773]">{formatDateTime(log.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {hasMore ? (
        <div className="flex justify-center">
          <Button isLoading={isLoadingMore} onClick={onLoadMore} variant="secondary">
            Load more events
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function describeMetadata(log: AuditLog) {
  const metadata = log.metadata ?? {};
  const keys = Object.keys(metadata);
  if (keys.length === 0) {
    return "No structured metadata attached to this event.";
  }

  return `${keys.slice(0, 3).join(", ")}${keys.length > 3 ? ` +${keys.length - 3} more` : ""}`;
}

function formatAuditLabel(value: string) {
  return value
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    .trim();
}

function shortId(value: string) {
  if (value.length <= 14) {
    return value;
  }

  return `${value.slice(0, 8)}...${value.slice(-4)}`;
}
