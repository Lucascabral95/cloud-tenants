package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Store struct {
	pool *pgxpool.Pool
}

type UsageMetric struct {
	Metric       string `json:"metric"`
	CurrentUsage int64  `json:"current_usage"`
	Limit        int64  `json:"limit"`
}

type UsageSummary struct {
	TenantID string        `json:"tenant_id"`
	Period   string        `json:"period"`
	Metrics  []UsageMetric `json:"metrics"`
}

type IncrementUsageRequest struct {
	TenantID string `json:"tenant_id"`
	Metric   string `json:"metric"`
	Amount   int64  `json:"amount"`
	Source   string `json:"source"`
	SourceID string `json:"source_id"`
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
	mux.HandleFunc("GET /internal/usage/current", s.handleCurrentUsage)
	mux.HandleFunc("POST /internal/usage/increment", s.handleIncrementUsage)
}

func (s *Server) handleCurrentUsage(w http.ResponseWriter, r *http.Request) {
	tenantID := r.URL.Query().Get("tenant_id")
	if tenantID == "" {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "tenant_id is required")
		return
	}

	summary, err := s.store.CurrentUsage(r.Context(), tenantID)
	if err != nil {
		writeStoreError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, summary)
}

func (s *Server) handleIncrementUsage(w http.ResponseWriter, r *http.Request) {
	var input IncrementUsageRequest
	defer r.Body.Close()
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Request body is invalid.")
		return
	}
	if input.TenantID == "" || input.Metric == "" || input.Amount == 0 {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "tenant_id, metric and amount are required.")
		return
	}

	summary, err := s.store.Increment(r.Context(), input)
	if err != nil {
		writeStoreError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, summary)
}

func (s *Store) CurrentUsage(ctx context.Context, tenantID string) (UsageSummary, error) {
	if err := s.ensureTenantLimits(ctx, tenantID); err != nil {
		return UsageSummary{}, err
	}

	period := currentPeriod()
	rows, err := s.pool.Query(ctx, `
		SELECT tpl.metric,
		       COALESCE(tuc.value, 0)::bigint,
		       tpl.limit_value::bigint
		FROM tenant_plan_limits tpl
		LEFT JOIN tenant_usage_counters tuc
		  ON tuc.tenant_id = tpl.tenant_id
		 AND tuc.metric = tpl.metric
		 AND tuc.period = $2
		WHERE tpl.tenant_id = $1
		  AND tpl.enabled = true
		ORDER BY tpl.metric ASC
	`, tenantID, period)
	if err != nil {
		return UsageSummary{}, err
	}
	defer rows.Close()

	metrics := make([]UsageMetric, 0)
	for rows.Next() {
		var metric UsageMetric
		if err := rows.Scan(&metric.Metric, &metric.CurrentUsage, &metric.Limit); err != nil {
			return UsageSummary{}, err
		}
		metrics = append(metrics, metric)
	}
	if err := rows.Err(); err != nil {
		return UsageSummary{}, err
	}

	return UsageSummary{TenantID: tenantID, Period: period, Metrics: metrics}, nil
}

func (s *Store) Increment(ctx context.Context, input IncrementUsageRequest) (UsageSummary, error) {
	if err := s.ensureTenantLimits(ctx, input.TenantID); err != nil {
		return UsageSummary{}, err
	}
	period := currentPeriod()
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return UsageSummary{}, err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `
		INSERT INTO tenant_usage_counters (tenant_id, metric, period, value, updated_at)
		VALUES ($1, $2, $3, $4, now())
		ON CONFLICT (tenant_id, metric, period)
		DO UPDATE SET value = tenant_usage_counters.value + EXCLUDED.value,
		              updated_at = now()
	`, input.TenantID, input.Metric, period, input.Amount); err != nil {
		return UsageSummary{}, err
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO usage_events (tenant_id, metric, period, delta, source, source_id, metadata)
		VALUES ($1, $2, $3, $4, $5, NULLIF($6, '')::uuid, '{}'::jsonb)
	`, input.TenantID, input.Metric, period, input.Amount, input.Source, input.SourceID); err != nil {
		return UsageSummary{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return UsageSummary{}, err
	}

	return s.CurrentUsage(ctx, input.TenantID)
}

func (s *Store) ensureTenantLimits(ctx context.Context, tenantID string) error {
	_, err := s.pool.Exec(ctx, `
		INSERT INTO tenant_plan_limits (tenant_id, metric, limit_value, enabled, updated_at)
		SELECT $1, metric, limit_value, true, now()
		FROM quota_rules
		WHERE plan_code = 'FREE'
		ON CONFLICT (tenant_id, metric) DO NOTHING
	`, tenantID)
	return err
}

func currentPeriod() string {
	return time.Now().UTC().Format("2006-01")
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
		"correlation_id": "usage-service",
	})
}

func writeStoreError(w http.ResponseWriter, err error) {
	if isSchemaMismatchError(err) {
		writeError(w, http.StatusServiceUnavailable, "SCHEMA_MIGRATION_REQUIRED", "Usage service schema is behind the running code. Run make db-migrate-usage and recreate the API services.")
		return
	}

	writeError(w, http.StatusInternalServerError, "USAGE_SERVICE_ERROR", "Usage service failed.")
}

func isSchemaMismatchError(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return false
	}

	return pgErr.Code == "42P01" || pgErr.Code == "42703"
}
