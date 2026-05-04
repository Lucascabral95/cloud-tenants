package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Store struct {
	pool *pgxpool.Pool
}

type AuditLog struct {
	ID            string          `json:"id"`
	TenantID      string          `json:"tenant_id"`
	ActorUserID   string          `json:"actor_user_id,omitempty"`
	Action        string          `json:"action"`
	EntityType    string          `json:"entity_type,omitempty"`
	EntityID      string          `json:"entity_id,omitempty"`
	Metadata      json.RawMessage `json:"metadata"`
	CorrelationID string          `json:"correlation_id,omitempty"`
	TraceID       string          `json:"trace_id,omitempty"`
	CreatedAt     time.Time       `json:"created_at"`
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

type Server struct {
	store *Store
}

func NewServer(store *Store) *Server {
	return &Server{store: store}
}

func (s *Server) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /internal/audit/logs", s.handleListLogs)
	mux.HandleFunc("POST /internal/audit/logs", s.handleAppendLog)
}

func (s *Server) handleListLogs(w http.ResponseWriter, r *http.Request) {
	tenantID := r.URL.Query().Get("tenant_id")
	if tenantID == "" {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "tenant_id is required.")
		return
	}
	logs, err := s.store.ListLogs(r.Context(), tenantID, readInt(r.URL.Query().Get("page_size"), 50))
	if err != nil {
		writeStoreError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": logs})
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

func (s *Store) ListLogs(ctx context.Context, tenantID string, pageSize int) ([]AuditLog, error) {
	if pageSize <= 0 || pageSize > 100 {
		pageSize = 50
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id::text,
		       tenant_id::text,
		       COALESCE(actor_user_id::text, ''),
		       action,
		       COALESCE(entity_type, ''),
		       COALESCE(entity_id, ''),
		       metadata::text,
		       COALESCE(correlation_id, ''),
		       COALESCE(trace_id, ''),
		       created_at
		FROM audit_logs
		WHERE tenant_id = $1
		ORDER BY created_at DESC
		LIMIT $2
	`, tenantID, pageSize)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	logs := make([]AuditLog, 0)
	for rows.Next() {
		var log AuditLog
		var metadata string
		if err := rows.Scan(&log.ID, &log.TenantID, &log.ActorUserID, &log.Action, &log.EntityType, &log.EntityID, &metadata, &log.CorrelationID, &log.TraceID, &log.CreatedAt); err != nil {
			return nil, err
		}
		log.Metadata = json.RawMessage(metadata)
		logs = append(logs, log)
	}
	return logs, rows.Err()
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
		          metadata::text, COALESCE(correlation_id, ''), COALESCE(trace_id, ''), created_at
	`, input.TenantID, input.ActorUserID, input.Action, input.EntityType, input.EntityID, string(input.Metadata), input.CorrelationID, input.TraceID).Scan(
		&log.ID, &log.TenantID, &log.ActorUserID, &log.Action, &log.EntityType, &log.EntityID,
		&metadata, &log.CorrelationID, &log.TraceID, &log.CreatedAt,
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

func readInt(value string, fallback int) int {
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return fallback
	}
	return parsed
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
