package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Store struct {
	pool *pgxpool.Pool
}

type PoolStats struct {
	AcquireCount      int64 `json:"acquire_count"`
	AcquiredConns     int32 `json:"acquired_connections"`
	IdleConns         int32 `json:"idle_connections"`
	TotalConns        int32 `json:"total_connections"`
	MaxConns          int32 `json:"max_connections"`
	EmptyAcquireCount int64 `json:"empty_acquire_count"`
}

type UsageMetric struct {
	Metric       string `json:"metric"`
	CurrentUsage int64  `json:"current_usage"`
	Limit        int64  `json:"limit"`
	IsUnlimited  bool   `json:"is_unlimited"`
}

type UsageSummary struct {
	TenantID string        `json:"tenant_id"`
	Period   string        `json:"period"`
	ResetAt  time.Time     `json:"reset_at"`
	Metrics  []UsageMetric `json:"metrics"`
}

type IncrementUsageRequest struct {
	TenantID string `json:"tenant_id"`
	Metric   string `json:"metric"`
	Amount   int64  `json:"amount"`
	Source   string `json:"source"`
	SourceID string `json:"source_id"`
}

type SyncPlanLimitsRequest struct {
	TenantID       string `json:"tenant_id"`
	PlanCode       string `json:"plan_code"`
	IdempotencyKey string `json:"idempotency_key"`
}

type UsageEvent struct {
	ID          string    `json:"id"`
	TenantID    string    `json:"tenant_id"`
	Metric      string    `json:"metric"`
	Period      string    `json:"period"`
	Delta       int64     `json:"delta"`
	Source      string    `json:"source"`
	SourceID    string    `json:"source_id,omitempty"`
	Occurrences int64     `json:"occurrences"`
	OccurredAt  time.Time `json:"occurred_at"`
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
	store *Store
}

func NewServer(store *Store) *Server {
	return &Server{store: store}
}

func (s *Server) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /internal/usage/current", s.handleCurrentUsage)
	mux.HandleFunc("GET /internal/usage/events", s.handleListUsageEvents)
	mux.HandleFunc("POST /internal/usage/increment", s.handleIncrementUsage)
	mux.HandleFunc("POST /internal/usage/consume", s.handleConsumeUsage)
	mux.HandleFunc("POST /internal/usage/plan-limits/sync", s.handleSyncPlanLimits)
	mux.HandleFunc("POST /internal/usage/plan-limits/disable", s.handleDisablePlanLimits)
}

func (s *Server) handleDisablePlanLimits(w http.ResponseWriter, r *http.Request) {
	var input SyncPlanLimitsRequest
	defer r.Body.Close()
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Request body is invalid.")
		return
	}
	if input.TenantID == "" {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "tenant_id is required.")
		return
	}

	if err := s.store.DisablePlanLimits(r.Context(), input.TenantID); err != nil {
		writeStoreError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{
		"tenant_id": input.TenantID,
		"status":    "DISABLED",
	})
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

func (s *Server) handleListUsageEvents(w http.ResponseWriter, r *http.Request) {
	tenantID := r.URL.Query().Get("tenant_id")
	if tenantID == "" {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "tenant_id is required")
		return
	}

	events, err := s.store.ListUsageEvents(
		r.Context(),
		tenantID,
		r.URL.Query().Get("metric"),
		readInt(r.URL.Query().Get("page_size"), 25, 100),
	)
	if err != nil {
		writeStoreError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": events})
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

func (s *Server) handleConsumeUsage(w http.ResponseWriter, r *http.Request) {
	var input IncrementUsageRequest
	defer r.Body.Close()
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Request body is invalid.")
		return
	}
	if input.TenantID == "" || input.Metric == "" || input.Amount <= 0 {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "tenant_id, metric and a positive amount are required.")
		return
	}

	summary, err := s.store.Consume(r.Context(), input)
	if err != nil {
		writeStoreError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, summary)
}

func (s *Server) handleSyncPlanLimits(w http.ResponseWriter, r *http.Request) {
	var input SyncPlanLimitsRequest
	defer r.Body.Close()
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Request body is invalid.")
		return
	}
	if input.TenantID == "" || input.PlanCode == "" {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "tenant_id and plan_code are required.")
		return
	}

	summary, err := s.store.SyncPlanLimits(r.Context(), input.TenantID, input.PlanCode)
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
		       tpl.limit_value::bigint,
		       tpl.is_unlimited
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
		if err := rows.Scan(&metric.Metric, &metric.CurrentUsage, &metric.Limit, &metric.IsUnlimited); err != nil {
			return UsageSummary{}, err
		}
		metrics = append(metrics, metric)
	}
	if err := rows.Err(); err != nil {
		return UsageSummary{}, err
	}

	return UsageSummary{
		TenantID: tenantID,
		Period:   period,
		ResetAt:  nextPeriodStart(),
		Metrics:  metrics,
	}, nil
}

func (s *Store) Increment(ctx context.Context, input IncrementUsageRequest) (UsageSummary, error) {
	return s.applyDelta(ctx, input, false)
}

func (s *Store) Consume(ctx context.Context, input IncrementUsageRequest) (UsageSummary, error) {
	return s.applyDelta(ctx, input, true)
}

func (s *Store) applyDelta(ctx context.Context, input IncrementUsageRequest, enforceLimit bool) (UsageSummary, error) {
	if err := s.ensureTenantLimits(ctx, input.TenantID); err != nil {
		return UsageSummary{}, err
	}
	period := currentPeriod()
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return UsageSummary{}, err
	}
	defer tx.Rollback(ctx)

	limit, err := s.readMetricLimit(ctx, tx, input.TenantID, input.Metric)
	if err != nil {
		return UsageSummary{}, err
	}
	currentValue, err := s.readCounterValue(ctx, tx, input.TenantID, input.Metric, period)
	if err != nil {
		return UsageSummary{}, err
	}
	if enforceLimit && !limit.IsUnlimited && currentValue+input.Amount > limit.LimitValue {
		return UsageSummary{}, usageLimitExceededError{
			Metric:       input.Metric,
			CurrentUsage: currentValue,
			Limit:        limit.LimitValue,
		}
	}

	nextValue := currentValue + input.Amount
	if nextValue < 0 {
		nextValue = 0
	}

	if _, err := tx.Exec(ctx, `
		UPDATE tenant_usage_counters
		SET value = $4,
		    updated_at = now()
		WHERE tenant_id = $1
		  AND metric = $2
		  AND period = $3
	`, input.TenantID, input.Metric, period, nextValue); err != nil {
		return UsageSummary{}, err
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO usage_events (tenant_id, metric, period, delta, source, source_id, metadata)
		VALUES ($1, $2, $3, $4, $5, NULLIF($6, ''), '{}'::jsonb)
	`, input.TenantID, input.Metric, period, input.Amount, input.Source, input.SourceID); err != nil {
		return UsageSummary{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return UsageSummary{}, err
	}

	return s.CurrentUsage(ctx, input.TenantID)
}

func (s *Store) SyncPlanLimits(ctx context.Context, tenantID string, planCode string) (UsageSummary, error) {
	commandTag, err := s.pool.Exec(ctx, `
		INSERT INTO tenant_plan_limits (tenant_id, metric, limit_value, is_unlimited, enabled, updated_at)
		SELECT $1, metric, limit_value, is_unlimited, true, now()
		FROM quota_rules
		WHERE plan_code = upper($2)
		ON CONFLICT (tenant_id, metric)
		DO UPDATE SET
		  limit_value = EXCLUDED.limit_value,
		  is_unlimited = EXCLUDED.is_unlimited,
		  enabled = true,
		  updated_at = now()
	`, tenantID, planCode)
	if err != nil {
		return UsageSummary{}, err
	}
	if commandTag.RowsAffected() == 0 {
		return UsageSummary{}, ErrUnknownPlan
	}

	return s.CurrentUsage(ctx, tenantID)
}

func (s *Store) DisablePlanLimits(ctx context.Context, tenantID string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE tenant_plan_limits
		SET enabled = false,
		    updated_at = now()
		WHERE tenant_id = $1
	`, tenantID)
	return err
}

func (s *Store) ListUsageEvents(ctx context.Context, tenantID string, metric string, pageSize int) ([]UsageEvent, error) {
	query := `
		WITH normalized_events AS (
			SELECT CASE
			         WHEN metric = 'monthly_requests'
			           THEN md5(metric || '|' || source || '|' || to_char(date_trunc('second', occurred_at), 'YYYY-MM-DD HH24:MI:SS'))
			         ELSE id::text
			       END AS grouped_id,
			       tenant_id::text,
			       metric,
			       period,
			       delta,
			       source,
			       COALESCE(source_id, '') AS source_id,
			       occurred_at
			FROM usage_events
			WHERE tenant_id = $1
	`
	args := []any{tenantID}
	if metric != "" {
		query += ` AND metric = $2`
		args = append(args, metric)
	}
	query += `
		),
		collapsed_events AS (
			SELECT grouped_id AS id,
			       tenant_id,
			       metric,
			       period,
			       SUM(delta)::bigint AS delta,
			       source,
			       CASE
			         WHEN COUNT(*) = 1 THEN MAX(source_id)
			         ELSE ''
			       END AS source_id,
			       COUNT(*)::bigint AS occurrences,
			       MAX(occurred_at) AS occurred_at
			FROM normalized_events
			GROUP BY grouped_id, tenant_id, metric, period, source
		)
		SELECT id,
		       tenant_id,
		       metric,
		       period,
		       delta,
		       source,
		       source_id,
		       occurrences,
		       occurred_at
		FROM collapsed_events
		ORDER BY occurred_at DESC
		LIMIT $` + strconv.Itoa(len(args)+1)
	args = append(args, pageSize)

	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	events := make([]UsageEvent, 0, pageSize)
	for rows.Next() {
		var event UsageEvent
		if err := rows.Scan(
			&event.ID,
			&event.TenantID,
			&event.Metric,
			&event.Period,
			&event.Delta,
			&event.Source,
			&event.SourceID,
			&event.Occurrences,
			&event.OccurredAt,
		); err != nil {
			return nil, err
		}
		events = append(events, event)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return events, nil
}

func (s *Store) ensureTenantLimits(ctx context.Context, tenantID string) error {
	_, err := s.pool.Exec(ctx, `
		INSERT INTO tenant_plan_limits (tenant_id, metric, limit_value, is_unlimited, enabled, updated_at)
		SELECT $1, metric, limit_value, is_unlimited, true, now()
		FROM quota_rules
		WHERE plan_code = 'FREE'
		ON CONFLICT (tenant_id, metric) DO NOTHING
	`, tenantID)
	return err
}

type tenantMetricLimit struct {
	LimitValue  int64
	IsUnlimited bool
}

func (s *Store) readMetricLimit(ctx context.Context, tx pgxExecutor, tenantID string, metric string) (tenantMetricLimit, error) {
	var limit tenantMetricLimit
	err := tx.QueryRow(ctx, `
		SELECT limit_value::bigint, is_unlimited
		FROM tenant_plan_limits
		WHERE tenant_id = $1
		  AND metric = $2
		  AND enabled = true
		FOR UPDATE
	`, tenantID, metric).Scan(&limit.LimitValue, &limit.IsUnlimited)
	if err != nil {
		return tenantMetricLimit{}, err
	}
	return limit, nil
}

func (s *Store) readCounterValue(ctx context.Context, tx pgxExecutor, tenantID string, metric string, period string) (int64, error) {
	if _, err := tx.Exec(ctx, `
		INSERT INTO tenant_usage_counters (tenant_id, metric, period, value, updated_at)
		VALUES ($1, $2, $3, 0, now())
		ON CONFLICT (tenant_id, metric, period) DO NOTHING
	`, tenantID, metric, period); err != nil {
		return 0, err
	}

	var currentValue int64
	err := tx.QueryRow(ctx, `
		SELECT COALESCE(value, 0)::bigint
		FROM tenant_usage_counters
		WHERE tenant_id = $1
		  AND metric = $2
		  AND period = $3
		FOR UPDATE
	`, tenantID, metric, period).Scan(&currentValue)
	if err == nil {
		return currentValue, nil
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, nil
	}
	return 0, err
}

func currentPeriod() string {
	return time.Now().UTC().Format("2006-01")
}

func nextPeriodStart() time.Time {
	now := time.Now().UTC()
	return time.Date(now.Year(), now.Month()+1, 1, 0, 0, 0, 0, time.UTC)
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
	var limitExceeded usageLimitExceededError
	if errors.As(err, &limitExceeded) {
		code := "USAGE_LIMIT_EXCEEDED"
		message := "The tenant has reached the configured usage limit."
		if limitExceeded.Metric == "monthly_requests" {
			code = "MONTHLY_REQUEST_LIMIT_EXCEEDED"
			message = "The tenant has reached the monthly request limit for the current plan."
		}
		writeJSON(w, http.StatusTooManyRequests, map[string]any{
			"code":           code,
			"message":        message,
			"metric":         limitExceeded.Metric,
			"current_usage":  limitExceeded.CurrentUsage,
			"limit":          limitExceeded.Limit,
			"correlation_id": "usage-service",
		})
		return
	}

	if errors.Is(err, ErrUnknownPlan) {
		writeError(w, http.StatusBadRequest, "UNKNOWN_PLAN", "Usage plan limits could not be synced because the plan code is invalid.")
		return
	}

	if isSchemaMismatchError(err) {
		writeError(w, http.StatusServiceUnavailable, "SCHEMA_MIGRATION_REQUIRED", "Usage service schema is behind the running code. Run make db-migrate-usage and recreate the API services.")
		return
	}

	writeError(w, http.StatusInternalServerError, "USAGE_SERVICE_ERROR", "Usage service failed.")
}

func readInt(value string, fallback int, max int) int {
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil || parsed <= 0 {
		return fallback
	}
	if parsed > max {
		return max
	}
	return parsed
}

func isSchemaMismatchError(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return false
	}

	return pgErr.Code == "42P01" || pgErr.Code == "42703"
}

type usageLimitExceededError struct {
	Metric       string
	CurrentUsage int64
	Limit        int64
}

func (e usageLimitExceededError) Error() string {
	return "usage limit exceeded"
}

var ErrUnknownPlan = errors.New("unknown plan")

type pgxExecutor interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}
