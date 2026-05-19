package httpapi

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type PoolStats struct {
	AcquireCount      int64 `json:"acquire_count"`
	AcquiredConns     int32 `json:"acquired_connections"`
	IdleConns         int32 `json:"idle_connections"`
	TotalConns        int32 `json:"total_connections"`
	MaxConns          int32 `json:"max_connections"`
	EmptyAcquireCount int64 `json:"empty_acquire_count"`
}

type Store struct {
	pool *pgxpool.Pool
}

type AuditLog struct {
	ID              string          `json:"id"`
	TenantID        string          `json:"tenant_id"`
	ActorUserID     string          `json:"actor_user_id,omitempty"`
	Action          string          `json:"action"`
	EntityType      string          `json:"entity_type,omitempty"`
	EntityID        string          `json:"entity_id,omitempty"`
	Metadata        json.RawMessage `json:"metadata"`
	CorrelationID   string          `json:"correlation_id,omitempty"`
	TraceID         string          `json:"trace_id,omitempty"`
	SchemaVersion   int             `json:"schema_version"`
	IngestionSource string          `json:"ingestion_source"`
	IngestedAt      time.Time       `json:"ingested_at"`
	CreatedAt       time.Time       `json:"created_at"`
}

type AppendAuditLogRequest struct {
	TenantID      string          `json:"tenant_id"`
	ActorUserID   string          `json:"actor_user_id"`
	Action        string          `json:"action"`
	EntityType    string          `json:"entity_type"`
	EntityID      string          `json:"entity_id"`
	Metadata      json.RawMessage `json:"metadata"`
	CorrelationID string          `json:"correlation_id"`
	TraceID       string          `json:"trace_id"`
}

func NewStore(pool *pgxpool.Pool) *Store {
	return &Store{pool: pool}
}

func (s *Store) Close() {
	s.pool.Close()
}

func (s *Store) Ping(ctx context.Context) error {
	return s.pool.Ping(ctx)
}

func (s *Store) PoolStats() PoolStats {
	stats := s.pool.Stat()
	return PoolStats{
		AcquireCount:      stats.AcquireCount(),
		AcquiredConns:     stats.AcquiredConns(),
		IdleConns:         stats.IdleConns(),
		TotalConns:        stats.TotalConns(),
		MaxConns:          stats.MaxConns(),
		EmptyAcquireCount: stats.EmptyAcquireCount(),
	}
}

type Server struct {
	store         *Store
	internalToken string
}

func NewServer(store *Store, internalToken string) *Server {
	return &Server{
		store:         store,
		internalToken: strings.TrimSpace(internalToken),
	}
}

func (s *Server) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /internal/audit/logs", s.withInternalAuth(s.handleListLogs))
	mux.HandleFunc("GET /internal/audit/facets", s.withInternalAuth(s.handleListFacets))
	mux.HandleFunc("POST /internal/audit/logs", s.withInternalAuth(s.handleAppendLog))
}

func (s *Server) handleListLogs(w http.ResponseWriter, r *http.Request) {
	input, queryErr := parseListLogsInput(r.URL.Query())
	if queryErr != nil {
		writeError(w, queryErr.status, queryErr.code, queryErr.message)
		return
	}

	result, err := s.store.ListLogs(r.Context(), input)
	if err != nil {
		writeStoreError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func (s *Server) handleListFacets(w http.ResponseWriter, r *http.Request) {
	input, queryErr := parseListFacetsInput(r.URL.Query())
	if queryErr != nil {
		writeError(w, queryErr.status, queryErr.code, queryErr.message)
		return
	}

	response, err := s.store.ListFacets(r.Context(), input)
	if err != nil {
		writeStoreError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, response)
}

func (s *Server) handleAppendLog(w http.ResponseWriter, r *http.Request) {
	var input AppendAuditLogRequest
	defer r.Body.Close()
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Request body is invalid.")
		return
	}
	if input.TenantID == "" || input.Action == "" {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "tenant_id and action are required.")
		return
	}

	log, err := s.store.AppendLog(r.Context(), input)
	if err != nil {
		writeStoreError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, log)
}

func (s *Store) ListLogs(ctx context.Context, input ListLogsInput) (ListLogsResult, error) {
	sql, args := buildListLogsQuery(input)
	rows, err := s.pool.Query(ctx, sql, args...)
	if err != nil {
		return ListLogsResult{}, err
	}
	defer rows.Close()

	logs := make([]AuditLog, 0)
	for rows.Next() {
		var log AuditLog
		var metadata string
		if err := rows.Scan(
			&log.ID,
			&log.TenantID,
			&log.ActorUserID,
			&log.Action,
			&log.EntityType,
			&log.EntityID,
			&metadata,
			&log.CorrelationID,
			&log.TraceID,
			&log.SchemaVersion,
			&log.IngestionSource,
			&log.IngestedAt,
			&log.CreatedAt,
		); err != nil {
			return ListLogsResult{}, err
		}
		log.Metadata = json.RawMessage(metadata)
		logs = append(logs, log)
	}
	if err := rows.Err(); err != nil {
		return ListLogsResult{}, err
	}

	response := ListLogsResult{
		Items:   logs,
		Page:    auditPage{PageSize: input.PageSize},
		Filters: input.Filters.echo(),
	}
	if len(logs) > input.PageSize {
		response.Page.HasMore = true
		response.Items = logs[:input.PageSize]
		cursor, err := encodeAuditCursor(response.Items[len(response.Items)-1], input.Filters.signature())
		if err != nil {
			return ListLogsResult{}, err
		}
		response.Page.NextCursor = cursor
	}

	return response, nil
}

func buildListLogsQuery(input ListLogsInput) (string, []any) {
	args := []any{input.TenantID}
	clauses := []string{"tenant_id = $1"}

	appendClause := func(column string, value any) {
		args = append(args, value)
		clauses = append(clauses, fmt.Sprintf("%s = $%d", column, len(args)))
	}

	if input.Filters.Action != "" {
		appendClause("action", input.Filters.Action)
	}
	if input.Filters.EntityType != "" {
		appendClause("entity_type", input.Filters.EntityType)
	}
	if input.Filters.EntityID != "" {
		appendClause("entity_id", input.Filters.EntityID)
	}
	if input.Filters.ActorUserID != "" {
		args = append(args, input.Filters.ActorUserID)
		clauses = append(clauses, fmt.Sprintf("actor_user_id = $%d::uuid", len(args)))
	}
	if input.Filters.CorrelationID != "" {
		appendClause("correlation_id", input.Filters.CorrelationID)
	}
	if input.Filters.TraceID != "" {
		appendClause("trace_id", input.Filters.TraceID)
	}
	if input.Filters.IngestionSource != "" {
		appendClause("ingestion_source", input.Filters.IngestionSource)
	}
	if input.Filters.From != nil {
		args = append(args, *input.Filters.From)
		clauses = append(clauses, fmt.Sprintf("created_at >= $%d", len(args)))
	}
	if input.Filters.To != nil {
		args = append(args, *input.Filters.To)
		clauses = append(clauses, fmt.Sprintf("created_at <= $%d", len(args)))
	}
	if input.Cursor != nil {
		args = append(args, input.Cursor.CreatedAt, input.Cursor.ID)
		clauses = append(clauses, fmt.Sprintf("(created_at, id) < ($%d, $%d::uuid)", len(args)-1, len(args)))
	}

	args = append(args, input.PageSize+1)

	return `
		SELECT id::text,
		       tenant_id::text,
		       COALESCE(actor_user_id::text, ''),
		       action,
		       COALESCE(entity_type, ''),
		       COALESCE(entity_id, ''),
		       metadata::text,
		       COALESCE(correlation_id, ''),
		       COALESCE(trace_id, ''),
		       schema_version,
		       ingestion_source,
		       ingested_at,
		       created_at
		FROM audit_logs
		WHERE ` + strings.Join(clauses, " AND ") + `
		ORDER BY created_at DESC, id DESC
		LIMIT $` + strconv.Itoa(len(args)) + `
	`, args
}

func (s *Store) ListFacets(ctx context.Context, input ListFacetsInput) (auditFacetsResponse, error) {
	now := time.Now().UTC()
	from := input.From
	if from == nil {
		lookback := facetLookbackStart(now)
		from = &lookback
	}

	actions, err := s.distinctFacetValues(ctx, "action", input.TenantID, from, input.To)
	if err != nil {
		return auditFacetsResponse{}, err
	}
	entityTypes, err := s.distinctFacetValues(ctx, "entity_type", input.TenantID, from, input.To)
	if err != nil {
		return auditFacetsResponse{}, err
	}
	ingestionSources, err := s.distinctFacetValues(ctx, "ingestion_source", input.TenantID, from, input.To)
	if err != nil {
		return auditFacetsResponse{}, err
	}

	return auditFacetsResponse{
		Actions:          actions,
		EntityTypes:      entityTypes,
		IngestionSources: ingestionSources,
	}, nil
}

func (s *Store) distinctFacetValues(ctx context.Context, column string, tenantID string, from *time.Time, to *time.Time) ([]string, error) {
	if _, ok := map[string]struct{}{
		"action":           {},
		"entity_type":      {},
		"ingestion_source": {},
	}[column]; !ok {
		return nil, fmt.Errorf("unsupported facet column %q", column)
	}

	args := []any{tenantID}
	clauses := []string{"tenant_id = $1", fmt.Sprintf("COALESCE(%s, '') <> ''", column)}

	if from != nil {
		args = append(args, *from)
		clauses = append(clauses, fmt.Sprintf("created_at >= $%d", len(args)))
	}
	if to != nil {
		args = append(args, *to)
		clauses = append(clauses, fmt.Sprintf("created_at <= $%d", len(args)))
	}
	args = append(args, maxFacetValues)

	rows, err := s.pool.Query(ctx, `
		SELECT DISTINCT `+column+`
		FROM audit_logs
		WHERE `+strings.Join(clauses, " AND ")+`
		ORDER BY 1
		LIMIT $`+strconv.Itoa(len(args))+`
	`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	values := make([]string, 0)
	for rows.Next() {
		var value string
		if err := rows.Scan(&value); err != nil {
			return nil, err
		}
		values = append(values, value)
	}

	return values, rows.Err()
}

func (s *Store) AppendLog(ctx context.Context, input AppendAuditLogRequest) (AuditLog, error) {
	if len(input.Metadata) == 0 {
		input.Metadata = json.RawMessage(`{}`)
	}
	var log AuditLog
	var metadata string
	err := s.pool.QueryRow(ctx, `
		INSERT INTO audit_logs (
			id, tenant_id, actor_user_id, action, entity_type, entity_id,
			metadata, correlation_id, trace_id, ingestion_source
		)
		VALUES (
			gen_random_uuid(), $1, NULLIF($2, '')::uuid, $3, NULLIF($4, ''),
			NULLIF($5, ''), $6::jsonb, NULLIF($7, ''), NULLIF($8, ''), 'HTTP'
		)
		RETURNING id::text, tenant_id::text, COALESCE(actor_user_id::text, ''),
		          action, COALESCE(entity_type, ''), COALESCE(entity_id, ''),
		          metadata::text, COALESCE(correlation_id, ''), COALESCE(trace_id, ''),
		          schema_version, ingestion_source, ingested_at, created_at
	`, input.TenantID, input.ActorUserID, input.Action, input.EntityType, input.EntityID, string(input.Metadata), input.CorrelationID, input.TraceID).Scan(
		&log.ID, &log.TenantID, &log.ActorUserID, &log.Action, &log.EntityType, &log.EntityID,
		&metadata, &log.CorrelationID, &log.TraceID, &log.SchemaVersion, &log.IngestionSource, &log.IngestedAt, &log.CreatedAt,
	)
	if err != nil {
		return AuditLog{}, err
	}
	log.Metadata = json.RawMessage(metadata)
	return log, nil
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]string{
		"code":           code,
		"message":        message,
		"correlation_id": "audit-service",
	})
}

func (s *Server) withInternalAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if s.internalToken == "" {
			next(w, r)
			return
		}

		headerValue := r.Header.Get("X-Internal-Service-Token")
		if subtle.ConstantTimeCompare([]byte(headerValue), []byte(s.internalToken)) != 1 {
			writeError(w, http.StatusForbidden, "FORBIDDEN", "The internal audit endpoint is not available.")
			return
		}

		next(w, r)
	}
}

func writeStoreError(w http.ResponseWriter, err error) {
	if isSchemaMismatchError(err) {
		writeError(w, http.StatusServiceUnavailable, "SCHEMA_MIGRATION_REQUIRED", "Audit service schema is behind the running code. Run make db-migrate-audit and recreate the API services.")
		return
	}

	writeError(w, http.StatusInternalServerError, "AUDIT_SERVICE_ERROR", "Audit service failed.")
}

func isSchemaMismatchError(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return false
	}

	return pgErr.Code == "42P01" || pgErr.Code == "42703"
}
