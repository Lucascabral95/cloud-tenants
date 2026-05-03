"use client";

import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { formatDateTime } from "@/shared/utils/format";
import { useAuditLogs } from "../hooks/use-audit-logs";

export function AuditLogTable() {
  const auditQuery = useAuditLogs();

  if (auditQuery.isLoading) {
    return (
      <div className="flex min-h-40 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const logs = auditQuery.data?.items ?? [];

  if (logs.length === 0) {
    return <EmptyState title="No audit logs" description="Critical tenant actions will appear here." />;
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200">
      <table className="w-full border-collapse bg-white text-sm">
        <thead className="bg-slate-50 text-left text-slate-500">
          <tr>
            <th className="px-4 py-3 font-medium">Action</th>
            <th className="px-4 py-3 font-medium">Entity</th>
            <th className="px-4 py-3 font-medium">Created</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {logs.map((log) => (
            <tr key={log.id}>
              <td className="px-4 py-3">
                <Badge tone="slate">{log.action}</Badge>
              </td>
              <td className="px-4 py-3 text-slate-600">{log.entity_type ?? "system"}</td>
              <td className="px-4 py-3 text-slate-600">{formatDateTime(log.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
