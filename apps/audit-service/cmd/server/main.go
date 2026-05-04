package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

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

	pool, err := pgxpool.New(ctx, getenv("AUDIT_DATABASE_URL", "postgresql://cloudtenants:cloudtenants@localhost:5432/audit_db?sslmode=disable"))
	if err != nil {
		logger.Error("database pool creation failed", slog.String("error", err.Error()))
		os.Exit(1)
	}

	store := httpapi.NewStore(pool)
	defer store.Close()
	if err := store.Ping(ctx); err != nil {
		logger.Error("database ping failed", slog.String("error", err.Error()))
		os.Exit(1)
	}

	runHTTPServer(ctx, "audit-service", getenv("AUDIT_HTTP_ADDR", ":8085"), logger, store)
}

func runHTTPServer(ctx context.Context, serviceName, addr string, logger *slog.Logger, store *httpapi.Store) {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"ok","service":"` + serviceName + `"}`))
	})
	httpapi.NewServer(store, getenv("INTERNAL_API_TOKEN", "")).Register(mux)

	server := &http.Server{
		Addr:              addr,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		logger.Info("http server listening", slog.String("addr", addr))
		errCh <- server.ListenAndServe()
	}()

	select {
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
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
