"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ApiRequestError } from "@/shared/api/client";
import { listAuditFacets, listAuditLogs, type AuditLogFilters } from "../api/audit.api";

export function useAuditLogs(filters: AuditLogFilters, pageSize = 25) {
  return useInfiniteQuery({
    queryKey: ["audit-logs", serializeAuditFilters(filters), pageSize],
    initialPageParam: "",
    queryFn: ({ signal, pageParam }) =>
      listAuditLogs(filters, {
        signal,
        cursor: pageParam || undefined,
        pageSize
      }),
    getNextPageParam: (lastPage) => (lastPage.page.has_more ? lastPage.page.next_cursor ?? undefined : undefined),
    staleTime: 20_000,
    refetchOnWindowFocus: false,
    retry: shouldRetryAuditQuery
  });
}

export function useAuditFacets(filters: Pick<AuditLogFilters, "from" | "to">) {
  return useQuery({
    queryKey: ["audit-facets", serializeAuditFilters(filters)],
    queryFn: ({ signal }) => listAuditFacets(filters, { signal }),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: shouldRetryAuditQuery
  });
}

function serializeAuditFilters(filters: Partial<AuditLogFilters>) {
  return JSON.stringify({
    action: filters.action ?? "",
    entity_type: filters.entity_type ?? "",
    entity_id: filters.entity_id ?? "",
    actor_user_id: filters.actor_user_id ?? "",
    correlation_id: filters.correlation_id ?? "",
    trace_id: filters.trace_id ?? "",
    ingestion_source: filters.ingestion_source ?? "",
    from: filters.from ?? "",
    to: filters.to ?? ""
  });
}

function shouldRetryAuditQuery(failureCount: number, error: unknown) {
  if (error instanceof ApiRequestError) {
    if ([400, 401, 403, 404].includes(error.status)) {
      return false;
    }

    if (error.code === "API_RUNTIME_STALE" || error.code === "SCHEMA_MIGRATION_REQUIRED") {
      return false;
    }
  }

  return failureCount < 2;
}
