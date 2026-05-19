package main

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/lucas/cloud-tenants/apps/tenant-service/internal/application"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	service := application.NewService()
	logger.Info("tenant service scaffold ready", slog.Bool("service_initialized", service != nil))

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(ctx, getenv("TENANT_DATABASE_URL", "postgresql://cloudtenants:cloudtenants@localhost:5432/tenant_db?sslmode=disable"))
	if err != nil {
		logger.Error("database pool initialization failed", slog.String("error", err.Error()))
		os.Exit(1)
	}
	defer pool.Close()

	runHTTPServer(ctx, "tenant-service", getenv("TENANT_HTTP_ADDR", ":8082"), logger, pool)
}

func runHTTPServer(ctx context.Context, serviceName, addr string, logger *slog.Logger, pool *pgxpool.Pool) {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"ok","service":"` + serviceName + `"}`))
	})
	mux.HandleFunc("POST /internal/tenants", handleCreateTenant(pool))
	mux.HandleFunc("/internal/tenants/", handleTenantSubroutes(pool))

	server := &http.Server{
		Addr:              addr,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		logger.Info("health server listening", slog.String("addr", addr))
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

type createTenantRequest struct {
	Name           string `json:"name"`
	Slug           string `json:"slug"`
	IdempotencyKey string `json:"idempotency_key"`
}

type tenantActionRequest struct {
	Reason         string `json:"reason"`
	IdempotencyKey string `json:"idempotency_key"`
}

func handleCreateTenant(pool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var input createTenantRequest
		defer r.Body.Close()
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Request body is invalid.")
			return
		}
		if input.Name == "" || input.Slug == "" || input.IdempotencyKey == "" {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "name, slug and idempotency_key are required.")
			return
		}

		var tenantID string
		var status string
		err := pool.QueryRow(r.Context(), `
			INSERT INTO tenants (id, name, slug, status)
			VALUES (gen_random_uuid(), $1, $2, 'ONBOARDING')
			ON CONFLICT (slug)
			DO UPDATE SET updated_at = now()
			RETURNING id::text, status
		`, input.Name, input.Slug).Scan(&tenantID, &status)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "TENANT_SERVICE_ERROR", "Tenant service failed.")
			return
		}

		writeJSON(w, http.StatusOK, map[string]any{
			"tenant_id": tenantID,
			"status":    status,
		})
	}
}

func handleTenantSubroutes(pool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		parts := strings.Split(strings.TrimPrefix(r.URL.Path, "/internal/tenants/"), "/")
		if len(parts) != 2 || r.Method != http.MethodPost {
			writeError(w, http.StatusNotFound, "NOT_FOUND", "Tenant route was not found.")
			return
		}

		tenantID := parts[0]
		var input tenantActionRequest
		defer r.Body.Close()
		_ = json.NewDecoder(r.Body).Decode(&input)

		switch parts[1] {
		case "activate":
			updateTenantStatus(w, r, pool, tenantID, "ACTIVE", "")
		case "onboarding-failed":
			updateTenantStatus(w, r, pool, tenantID, "ONBOARDING_FAILED", input.Reason)
		default:
			writeError(w, http.StatusNotFound, "NOT_FOUND", "Tenant route was not found.")
		}
	}
}

func updateTenantStatus(w http.ResponseWriter, r *http.Request, pool *pgxpool.Pool, tenantID string, status string, reason string) {
	tx, err := pool.Begin(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "TENANT_SERVICE_ERROR", "Tenant service failed.")
		return
	}
	defer tx.Rollback(r.Context())

	var name string
	var slug string
	if err := tx.QueryRow(r.Context(), `
		UPDATE tenants
		SET status = $2,
		    updated_at = now()
		WHERE id = $1
		RETURNING name, slug
	`, tenantID, status).Scan(&name, &slug); err != nil {
		writeError(w, http.StatusNotFound, "TENANT_NOT_FOUND", "Tenant was not found.")
		return
	}
	_, _ = tx.Exec(r.Context(), `
		INSERT INTO tenant_status_history (id, tenant_id, previous_status, new_status, reason)
		VALUES (gen_random_uuid(), $1, NULL, $2, NULLIF($3, ''))
	`, tenantID, status, reason)

	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, http.StatusInternalServerError, "TENANT_SERVICE_ERROR", "Tenant service failed.")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"tenant": map[string]any{
			"tenant_id": tenantID,
			"name":      name,
			"slug":      slug,
			"status":    status,
		},
	})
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
		"correlation_id": "tenant-service",
	})
}

func getenv(key, fallback string) string {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}

	return value
}
