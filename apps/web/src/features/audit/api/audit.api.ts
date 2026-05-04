import { apiFetch } from "@/shared/api/client";

type RequestOptions = {
  signal?: AbortSignal;
};

export type AuditLogFilters = {
  action?: string;
  entity_type?: string;
  entity_id?: string;
  actor_user_id?: string;
  correlation_id?: string;
  trace_id?: string;
  ingestion_source?: string;
  from?: string;
  to?: string;
};

export type AuditLog = {
  id: string;
  tenant_id: string;
  actor_user_id?: string;
  action: string;
  entity_type?: string;
  entity_id?: string;
  metadata?: Record<string, unknown> | null;
  correlation_id?: string;
  trace_id?: string;
  schema_version: number;
  ingestion_source: string;
  ingested_at: string;
  created_at: string;
};

export type AuditPage = {
  page_size: number;
  next_cursor?: string;
  has_more: boolean;
};

export type AuditLogsResponse = {
  items: AuditLog[];
  page: AuditPage;
  filters: AuditLogFilters;
};

export type AuditFacetsResponse = {
  actions: string[];
  entity_types: string[];
  ingestion_sources: string[];
};

type ListAuditLogsOptions = RequestOptions & {
  cursor?: string;
  pageSize?: number;
};

export async function listAuditLogs(filters: AuditLogFilters, options?: ListAuditLogsOptions) {
  const query = buildAuditQuery({
    ...filters,
    cursor: options?.cursor,
    page_size: options?.pageSize ? String(options.pageSize) : undefined
  });

  return apiFetch<AuditLogsResponse>(`/api/audit/logs${query}`, {
    signal: options?.signal
  });
}

export async function listAuditFacets(filters?: Pick<AuditLogFilters, "from" | "to">, options?: RequestOptions) {
  const query = buildAuditQuery(filters ?? {});

  return apiFetch<AuditFacetsResponse>(`/api/audit/facets${query}`, {
    signal: options?.signal
  });
}

function buildAuditQuery(filters: Record<string, string | undefined>) {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(filters)) {
    const normalized = value?.trim();
    if (normalized) {
      params.set(key, normalized);
    }
  }

  const query = params.toString();
  return query ? `?${query}` : "";
}
