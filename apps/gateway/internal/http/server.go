package httpserver

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	stdhttp "net/http"
	"time"

	"github.com/lucas/cloud-tenants/apps/gateway/internal/config"
	"github.com/lucas/cloud-tenants/apps/gateway/internal/middleware"
	"github.com/lucas/cloud-tenants/apps/gateway/internal/observability"
)

type Server struct {
	httpServer *stdhttp.Server
	logger     *slog.Logger
}

func NewServer(cfg config.Config, logger *slog.Logger) *Server {
	mux := stdhttp.NewServeMux()
	mux.HandleFunc("GET /health", healthHandler)
	mux.Handle("GET /metrics", observability.MetricsHandler(cfg.ServiceName))

	for _, route := range mvpRoutes() {
		mux.HandleFunc(route, notImplementedHandler)
	}

	handler := middleware.CorrelationID(mux)

	return &Server{
		httpServer: &stdhttp.Server{
			Addr:              cfg.HTTPAddr,
			Handler:           handler,
			ReadHeaderTimeout: 5 * time.Second,
		},
		logger: logger,
	}
}

func (s *Server) Run(ctx context.Context) error {
	errCh := make(chan error, 1)
	go func() {
		s.logger.Info("gateway listening", slog.String("addr", s.httpServer.Addr))
		errCh <- s.httpServer.ListenAndServe()
	}()

	select {
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return s.httpServer.Shutdown(shutdownCtx)
	case err := <-errCh:
		if errors.Is(err, stdhttp.ErrServerClosed) {
			return nil
		}
		return err
	}
}

func healthHandler(w stdhttp.ResponseWriter, r *stdhttp.Request) {
	writeJSON(w, stdhttp.StatusOK, map[string]string{
		"status":         "ok",
		"service":        "gateway",
		"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
	})
}

func notImplementedHandler(w stdhttp.ResponseWriter, r *stdhttp.Request) {
	writeJSON(w, stdhttp.StatusNotImplemented, map[string]string{
		"code":           "NOT_IMPLEMENTED",
		"message":        "route is declared in the MVP contract but not implemented yet",
		"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
	})
}

func writeJSON(w stdhttp.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func mvpRoutes() []string {
	return []string{
		"POST /api/v1/auth/register-company",
		"POST /api/v1/auth/login",
		"POST /api/v1/auth/refresh",
		"POST /api/v1/auth/logout",
		"GET /api/v1/me",
		"GET /api/v1/tenants/current",
		"POST /api/v1/projects",
		"GET /api/v1/projects",
		"GET /api/v1/usage/current",
		"POST /api/v1/billing/upgrade",
		"GET /api/v1/audit/logs",
	}
}
