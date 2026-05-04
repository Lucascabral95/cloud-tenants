"use client";

import type { Dispatch, SetStateAction } from "react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { getErrorMessage } from "@/shared/api/errors";
import { formatDateTime } from "@/shared/utils/format";
import { type AuditLog, type AuditLogFilters } from "../api/audit.api";
import { useAuditFacets, useAuditLogs } from "../hooks/use-audit-logs";
import { AuditLogTable } from "./audit-log-table";

const emptyFilters: AuditLogFilters = {
  action: "",
  entity_type: "",
  entity_id: "",
  actor_user_id: "",
  correlation_id: "",
  trace_id: "",
  ingestion_source: "",
  from: "",
  to: ""
};

const pageSize = 25;

export function AuditConsole() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const appliedFilters = useMemo(() => readFiltersFromSearchParams(searchParams), [searchParams]);
  const [draftFilters, setDraftFilters] = useState<AuditLogFilters>(appliedFilters);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);

  useEffect(() => {
    setDraftFilters(appliedFilters);
  }, [appliedFilters]);

  const logsQuery = useAuditLogs(toApiFilters(appliedFilters), pageSize);
  const facetsQuery = useAuditFacets(toRangeFilters(appliedFilters));
  const logs = useMemo(() => logsQuery.data?.pages.flatMap((page) => page.items) ?? [], [logsQuery.data]);
  const selectedLog = useMemo(() => logs.find((log) => log.id === selectedLogId) ?? null, [logs, selectedLogId]);
  const hasLogs = logs.length > 0;

  useEffect(() => {
    if (selectedLogId && !selectedLog) {
      setSelectedLogId(null);
    }
  }, [selectedLog, selectedLogId]);

  return (
    <div className="grid gap-5">
      <section className="grid gap-4 xl:grid-cols-[360px_1fr]">
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-[#10283f]">Audit filters</h2>
                <p className="mt-1 text-sm text-[#5b6773]">Tenant-scoped lookup with stable cursor pagination and exact-match filters.</p>
              </div>
              <Badge tone="slate">{countActiveFilters(appliedFilters)} active</Badge>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4">
            {facetsQuery.isError ? (
              <Alert tone="error">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <span>Filter options are temporarily unavailable. Exact-match filters still work.</span>
                  <Button isLoading={facetsQuery.isFetching} onClick={() => facetsQuery.refetch()} type="button" variant="secondary">
                    Retry filters
                  </Button>
                </div>
              </Alert>
            ) : null}

            <FormField id="audit-action" label="Action">
              <Select id="audit-action" value={draftFilters.action} onChange={(event) => updateFilter(setDraftFilters, "action", event.target.value)}>
                <option value="">All actions</option>
                {(facetsQuery.data?.actions ?? []).map((action) => (
                  <option key={action} value={action}>
                    {formatAuditLabel(action)}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField id="audit-entity-type" label="Entity type">
              <Select id="audit-entity-type" value={draftFilters.entity_type} onChange={(event) => updateFilter(setDraftFilters, "entity_type", event.target.value)}>
                <option value="">All entity types</option>
                {(facetsQuery.data?.entity_types ?? []).map((entityType) => (
                  <option key={entityType} value={entityType}>
                    {formatAuditLabel(entityType)}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField id="audit-ingestion-source" label="Ingestion source">
              <Select
                id="audit-ingestion-source"
                value={draftFilters.ingestion_source}
                onChange={(event) => updateFilter(setDraftFilters, "ingestion_source", event.target.value)}
              >
                <option value="">All sources</option>
                {(facetsQuery.data?.ingestion_sources ?? []).map((source) => (
                  <option key={source} value={source}>
                    {formatAuditLabel(source)}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField id="audit-entity-id" label="Entity id">
              <Input id="audit-entity-id" placeholder="project id or external reference" value={draftFilters.entity_id} onChange={(event) => updateFilter(setDraftFilters, "entity_id", event.target.value)} />
            </FormField>

            <FormField id="audit-actor-user-id" label="Actor user id">
              <Input id="audit-actor-user-id" placeholder="UUID" value={draftFilters.actor_user_id} onChange={(event) => updateFilter(setDraftFilters, "actor_user_id", event.target.value)} />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="audit-from" label="From">
                <Input id="audit-from" type="date" value={draftFilters.from} onChange={(event) => updateFilter(setDraftFilters, "from", event.target.value)} />
              </FormField>
              <FormField id="audit-to" label="To">
                <Input id="audit-to" type="date" value={draftFilters.to} onChange={(event) => updateFilter(setDraftFilters, "to", event.target.value)} />
              </FormField>
            </div>

            <FormField id="audit-correlation-id" label="Correlation id">
              <Input id="audit-correlation-id" placeholder="Request correlation id" value={draftFilters.correlation_id} onChange={(event) => updateFilter(setDraftFilters, "correlation_id", event.target.value)} />
            </FormField>

            <FormField id="audit-trace-id" label="Trace id">
              <Input id="audit-trace-id" placeholder="Distributed trace id" value={draftFilters.trace_id} onChange={(event) => updateFilter(setDraftFilters, "trace_id", event.target.value)} />
            </FormField>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button onClick={() => applyFilters(startTransition, pathname, router, draftFilters)} variant="primary">
                {isPending ? "Applying..." : "Apply filters"}
              </Button>
              <Button
                onClick={() =>
                  startTransition(() => {
                    router.replace(pathname);
                  })
                }
                variant="secondary"
              >
                Reset
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-base font-black text-[#10283f]">Tenant audit trail</h2>
                <p className="mt-1 text-sm text-[#5b6773]">Sensitive operational events, request traces and actor identities.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="teal">Cursor pagination</Badge>
                <Badge tone="slate">{logs.length} loaded</Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4">
            {logsQuery.isError ? (
              <Alert tone="error">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <span>{getErrorMessage(logsQuery.error)}</span>
                  <Button isLoading={logsQuery.isFetching} onClick={() => logsQuery.refetch()} type="button" variant="secondary">
                    Retry audit
                  </Button>
                </div>
              </Alert>
            ) : null}

            {logsQuery.isPending && !hasLogs ? (
              <div className="flex min-h-64 items-center justify-center">
                <Spinner />
              </div>
            ) : logsQuery.isError && !hasLogs ? null : !hasLogs ? (
              <EmptyState
                title="No audit events match this view"
                description="Change the filters or wait for new critical tenant activity to be recorded."
              />
            ) : (
              <AuditLogTable
                hasMore={Boolean(logsQuery.hasNextPage)}
                isLoadingMore={logsQuery.isFetchingNextPage}
                logs={logs}
                onLoadMore={() => logsQuery.fetchNextPage()}
                onSelectLog={(log) => setSelectedLogId(log.id)}
              />
            )}
          </CardContent>
        </Card>
      </section>

      {selectedLog ? <AuditLogDetailDrawer log={selectedLog} onClose={() => setSelectedLogId(null)} /> : null}
    </div>
  );
}

function AuditLogDetailDrawer({ log, onClose }: { log: AuditLog; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#10283f]/20">
      <button aria-label="Close audit log detail" className="hidden flex-1 cursor-default md:block" onClick={onClose} type="button" />
      <aside className="h-full w-full overflow-y-auto border-l border-[#d8d6cf] bg-[#fdfdfb] p-4 shadow-2xl md:max-w-2xl md:p-6">
        <div className="grid gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-[#f5a623]">Audit event</p>
              <h3 className="mt-2 text-2xl font-black tracking-tight text-[#10283f]">{formatAuditLabel(log.action)}</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge tone="slate">{formatAuditLabel(log.entity_type ?? "system")}</Badge>
                <Badge tone="teal">{formatAuditLabel(log.ingestion_source)}</Badge>
              </div>
            </div>
            <Button onClick={onClose} variant="ghost">
              Close
            </Button>
          </div>

          <Card>
            <CardHeader>
              <h3 className="text-sm font-black text-[#10283f]">Identifiers</h3>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <AuditField label="Event id" value={log.id} />
              <AuditField label="Tenant id" value={log.tenant_id} />
              <AuditField label="Actor user id" value={log.actor_user_id || "System"} />
              <AuditField label="Entity id" value={log.entity_id || "Not applicable"} />
              <AuditField label="Correlation id" value={log.correlation_id || "Not available"} />
              <AuditField label="Trace id" value={log.trace_id || "Not available"} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h3 className="text-sm font-black text-[#10283f]">Timing and ingestion</h3>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <AuditField label="Created at" value={formatDateTime(log.created_at)} />
              <AuditField label="Ingested at" value={formatDateTime(log.ingested_at)} />
              <AuditField label="Schema version" value={String(log.schema_version)} />
              <AuditField label="Source" value={formatAuditLabel(log.ingestion_source)} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h3 className="text-sm font-black text-[#10283f]">Metadata</h3>
            </CardHeader>
            <CardContent>
              <pre className="overflow-x-auto rounded-md border border-[#d8d6cf] bg-[#faf9f6] p-4 text-xs leading-6 text-[#10283f]">
                {JSON.stringify(log.metadata ?? {}, null, 2)}
              </pre>
            </CardContent>
          </Card>
        </div>
      </aside>
    </div>
  );
}

function AuditField({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-2">
      <p className="text-xs font-black uppercase tracking-[0.14em] text-[#6a7480]">{label}</p>
      <p className="break-all text-sm font-semibold text-[#10283f]">{value}</p>
    </div>
  );
}

function readFiltersFromSearchParams(searchParams: ReadonlySearchParamsLike): AuditLogFilters {
  return {
    ...emptyFilters,
    action: readSearchValue(searchParams, "action"),
    entity_type: readSearchValue(searchParams, "entity_type"),
    entity_id: readSearchValue(searchParams, "entity_id"),
    actor_user_id: readSearchValue(searchParams, "actor_user_id"),
    correlation_id: readSearchValue(searchParams, "correlation_id"),
    trace_id: readSearchValue(searchParams, "trace_id"),
    ingestion_source: readSearchValue(searchParams, "ingestion_source"),
    from: readDateValue(searchParams, "from"),
    to: readDateValue(searchParams, "to")
  };
}

function readSearchValue(searchParams: ReadonlySearchParamsLike, key: string) {
  return searchParams.get(key)?.trim() ?? "";
}

function readDateValue(searchParams: ReadonlySearchParamsLike, key: string) {
  const value = searchParams.get(key)?.trim() ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

function toApiFilters(filters: AuditLogFilters): AuditLogFilters {
  return {
    ...filters,
    from: toUtcBoundary(filters.from, "start"),
    to: toUtcBoundary(filters.to, "end")
  };
}

function toRangeFilters(filters: AuditLogFilters) {
  return {
    from: toUtcBoundary(filters.from, "start"),
    to: toUtcBoundary(filters.to, "end")
  };
}

function toUtcBoundary(value: string | undefined, boundary: "start" | "end") {
  if (!value) {
    return "";
  }

  const suffix = boundary === "start" ? "T00:00:00.000Z" : "T23:59:59.999Z";
  return new Date(`${value}${suffix}`).toISOString();
}

function applyFilters(
  startTransition: (callback: () => void) => void,
  pathname: string,
  router: ReturnType<typeof useRouter>,
  filters: AuditLogFilters
) {
  startTransition(() => {
    const params = new URLSearchParams();

    for (const [key, value] of Object.entries(filters)) {
      const normalized = value?.trim();
      if (normalized) {
        params.set(key, normalized);
      }
    }

    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  });
}

function countActiveFilters(filters: AuditLogFilters) {
  return Object.values(filters).filter((value) => Boolean(value?.trim())).length;
}

function updateFilter(setDraftFilters: Dispatch<SetStateAction<AuditLogFilters>>, key: keyof AuditLogFilters, value: string) {
  setDraftFilters((current) => ({
    ...current,
    [key]: value
  }));
}

function formatAuditLabel(value: string) {
  return value
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    .trim();
}

type ReadonlySearchParamsLike = {
  get(name: string): string | null;
};
