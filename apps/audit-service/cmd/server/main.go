package main

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/lucas/cloud-tenants/apps/audit-service/internal/application"
	"github.com/lucas/cloud-tenants/apps/audit-service/internal/httpapi"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	service := application.NewService()
	logger.Info("audit service scaffold ready", slog.Bool("service_initialized", service != nil))

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := newPool(ctx, "AUDIT", getenv("AUDIT_DATABASE_URL", "postgresql://cloudtenants:cloudtenants@localhost:5432/audit_db?sslmode=disable"))
	if err != nil {
		logger.Error("database pool creation failed", slog.String("error", err.Error()))
		os.Exit(1)
	}
	defer pool.Close()

	store := httpapi.NewStore(pool)
	if err := store.Ping(ctx); err != nil {
		logger.Error("database ping failed", slog.String("error", err.Error()))
		os.Exit(1)
	}

	runHTTPServer(ctx, "audit-service", getenv("AUDIT_HTTP_ADDR", ":8085"), logger, store)
}

func runHTTPServer(ctx context.Context, serviceName, addr string, logger *slog.Logger, store *httpapi.Store) {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		healthCtx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()

		status := http.StatusOK
		body := map[string]any{
			"status":   "ok",
			"service":  serviceName,
			"database": map[string]any{"status": "up", "pool": store.PoolStats()},
		}
		if err := store.Ping(healthCtx); err != nil {
			status = http.StatusServiceUnavailable
			body["status"] = "degraded"
			body["database"] = map[string]any{
				"status": "down",
				"error":  err.Error(),
				"pool":   store.PoolStats(),
			}
		}

		writeJSON(w, status, body)
	})
	httpapi.NewServer(store, getenv("INTERNAL_API_TOKEN", "")).Register(mux)

	server := &http.Server{
		Addr:              addr,
		Handler:           mux,
		ReadHeaderTimeout: getenvDuration("AUDIT_HTTP_READ_HEADER_TIMEOUT_MS", 5*time.Second),
		ReadTimeout:       getenvDuration("AUDIT_HTTP_READ_TIMEOUT_MS", 15*time.Second),
		WriteTimeout:      getenvDuration("AUDIT_HTTP_WRITE_TIMEOUT_MS", 15*time.Second),
		IdleTimeout:       getenvDuration("AUDIT_HTTP_IDLE_TIMEOUT_MS", 60*time.Second),
	}

	errCh := make(chan error, 1)
	go func() {
		logger.Info("http server listening", slog.String("addr", addr))
		errCh <- server.ListenAndServe()
	}()

	select {
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), getenvDuration("AUDIT_HTTP_SHUTDOWN_TIMEOUT_MS", 15*time.Second))
		defer cancel()
		if err := server.Shutdown(shutdownCtx); err != nil {
			logger.Error("health server shutdown failed", slog.String("error", err.Error()))
			os.Exit(1)
		}
	case err := <-errCh:
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("health server failed", slog.String("error", err.Error()))
			os.Exit(1)
		}
	}
}

func getenv(key, fallback string) string {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}

	return value
}

func getenvInt(key string, fallback int) int {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}

	parsed, err := strconv.Atoi(value)
	if err != nil || parsed <= 0 {
		return fallback
	}

	return parsed
}

func getenvDuration(key string, fallback time.Duration) time.Duration {
	return time.Duration(getenvInt(key, int(fallback/time.Millisecond))) * time.Millisecond
}

func newPool(ctx context.Context, prefix string, databaseURL string) (*pgxpool.Pool, error) {
	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, err
	}

	config.MinConns = int32(getenvInt(prefix+"_DATABASE_POOL_MIN_CONNS", 2))
	config.MaxConns = int32(getenvInt(prefix+"_DATABASE_POOL_MAX_CONNS", 20))
	if config.MinConns > config.MaxConns {
		config.MinConns = config.MaxConns
	}
	config.MaxConnIdleTime = getenvDuration(prefix+"_DATABASE_MAX_CONN_IDLE_TIME_MS", 30*time.Second)
	config.MaxConnLifetime = getenvDuration(prefix+"_DATABASE_MAX_CONN_LIFETIME_MS", 30*time.Minute)
	config.HealthCheckPeriod = getenvDuration(prefix+"_DATABASE_HEALTHCHECK_PERIOD_MS", 30*time.Second)
	config.ConnConfig.ConnectTimeout = getenvDuration(prefix+"_DATABASE_CONNECT_TIMEOUT_MS", 5*time.Second)
	config.ConnConfig.RuntimeParams["statement_timeout"] = strconv.Itoa(getenvInt(prefix+"_DATABASE_STATEMENT_TIMEOUT_MS", 15000))
	config.ConnConfig.RuntimeParams["idle_in_transaction_session_timeout"] = strconv.Itoa(getenvInt(prefix+"_DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MS", 10000))
	config.ConnConfig.Tracer = nil
	config.BeforeAcquire = func(_ context.Context, conn *pgx.Conn) bool {
		return !conn.IsClosed()
	}

	return pgxpool.NewWithConfig(ctx, config)
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}
