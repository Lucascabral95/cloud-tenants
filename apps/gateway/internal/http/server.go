package httpserver

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	stdhttp "net/http"
	"strings"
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

	authProxy := newAuthProxy(cfg.AuthHTTPURL)
	mux.HandleFunc("POST /api/v1/auth/register-company", authProxy.handle("/internal/auth/register-company"))
	mux.HandleFunc("POST /api/v1/auth/login", authProxy.handle("/internal/auth/login"))
	mux.HandleFunc("POST /api/v1/auth/refresh", authProxy.handle("/internal/auth/refresh"))
	mux.HandleFunc("POST /api/v1/auth/logout", authProxy.handle("/internal/auth/logout"))
	mux.HandleFunc("GET /api/v1/me", authProxy.handle("/internal/auth/me"))
	mux.HandleFunc("GET /api/v1/auth/onboarding-status/", authProxy.handleOnboardingStatus)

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
		"GET /api/v1/tenants/current",
		"POST /api/v1/projects",
		"GET /api/v1/projects",
		"GET /api/v1/usage/current",
		"POST /api/v1/billing/upgrade",
		"GET /api/v1/audit/logs",
	}
}

type authProxy struct {
	baseURL string
	client  *stdhttp.Client
}

func newAuthProxy(baseURL string) authProxy {
	return authProxy{
		baseURL: strings.TrimRight(baseURL, "/"),
		client:  &stdhttp.Client{Timeout: 10 * time.Second},
	}
}

func (p authProxy) handle(targetPath string) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		p.proxy(w, r, targetPath)
	}
}

func (p authProxy) handleOnboardingStatus(w stdhttp.ResponseWriter, r *stdhttp.Request) {
	sagaID := strings.TrimPrefix(r.URL.Path, "/api/v1/auth/onboarding-status/")
	if sagaID == "" {
		writeJSON(w, stdhttp.StatusBadRequest, map[string]string{
			"code":           "VALIDATION_ERROR",
			"message":        "saga_id is required",
			"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
		})
		return
	}

	p.proxy(w, r, "/internal/auth/onboarding-status/"+sagaID)
}

func (p authProxy) proxy(w stdhttp.ResponseWriter, r *stdhttp.Request, targetPath string) {
	request, err := stdhttp.NewRequestWithContext(r.Context(), r.Method, p.baseURL+targetPath, r.Body)
	if err != nil {
		writeJSON(w, stdhttp.StatusInternalServerError, map[string]string{
			"code":           "GATEWAY_PROXY_ERROR",
			"message":        "failed to create upstream request",
			"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
		})
		return
	}

	copyHeader(request.Header, r.Header, "Authorization")
	copyHeader(request.Header, r.Header, "Content-Type")
	copyHeader(request.Header, r.Header, "Idempotency-Key")
	copyHeader(request.Header, r.Header, "X-Correlation-Id")

	response, err := p.client.Do(request)
	if err != nil {
		writeJSON(w, stdhttp.StatusServiceUnavailable, map[string]string{
			"code":           "AUTH_SERVICE_UNAVAILABLE",
			"message":        "authentication service is unavailable",
			"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
		})
		return
	}
	defer response.Body.Close()

	w.Header().Set("Content-Type", response.Header.Get("Content-Type"))
	w.WriteHeader(response.StatusCode)
	_, _ = io.Copy(w, response.Body)
}

func copyHeader(target stdhttp.Header, source stdhttp.Header, key string) {
	if value := source.Get(key); value != "" {
		target.Set(key, value)
	}
}
