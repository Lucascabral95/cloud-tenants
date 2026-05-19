package httpserver

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	stdhttp "net/http"
	"net/url"
	"strings"
	"time"

	"github.com/lucas/cloud-tenants/apps/gateway/internal/config"
	_ "github.com/lucas/cloud-tenants/apps/gateway/internal/http/swagger"
	"github.com/lucas/cloud-tenants/apps/gateway/internal/middleware"
	"github.com/lucas/cloud-tenants/apps/gateway/internal/observability"
	httpSwagger "github.com/swaggo/http-swagger/v2"
)

type Server struct {
	httpServer      *stdhttp.Server
	logger          *slog.Logger
	shutdownTimeout time.Duration
}

func NewServer(cfg config.Config, logger *slog.Logger) *Server {
	mux := stdhttp.NewServeMux()
	mux.HandleFunc("GET /health", healthHandler)
	mux.Handle("GET /metrics", observability.MetricsHandler(cfg.ServiceName))
	mux.HandleFunc("GET /docs", swaggerDocsRedirectHandler)
	mux.HandleFunc("GET /docs/", httpSwagger.Handler(
		httpSwagger.URL("/docs/doc.json"),
		httpSwagger.DocExpansion("none"),
		httpSwagger.PersistAuthorization(true),
	))

	authProxy := newAuthProxy(cfg.AuthHTTPURL, cfg.InternalAPIToken, cfg.ProxyTimeout)
	billingProxy := newServiceProxy(cfg.BillingHTTPURL, "billing-service", cfg.InternalAPIToken, cfg.ProxyTimeout)
	sagaProxy := newServiceProxy(cfg.SagaHTTPURL, "saga-orchestrator", cfg.InternalAPIToken, cfg.ProxyTimeout)
	projectProxy := newServiceProxy(cfg.ProjectHTTPURL, "project-service", cfg.InternalAPIToken, cfg.ProxyTimeout)
	usageProxy := newServiceProxy(cfg.UsageHTTPURL, "usage-service", cfg.InternalAPIToken, cfg.ProxyTimeout)
	auditProxy := newServiceProxy(cfg.AuditHTTPURL, "audit-service", cfg.InternalAPIToken, cfg.ProxyTimeout)

	mux.HandleFunc("POST /api/v1/auth/register-company", handleRegisterCompany(sagaProxy))
	mux.HandleFunc("POST /api/v1/auth/login", authProxy.handle("/internal/auth/login"))
	mux.HandleFunc("POST /api/v1/auth/refresh", authProxy.handle("/internal/auth/refresh"))
	mux.HandleFunc("POST /api/v1/auth/logout", authProxy.handle("/internal/auth/logout"))
	mux.HandleFunc("GET /api/v1/me", authProxy.handle("/internal/auth/me"))
	mux.HandleFunc("GET /api/v1/auth/onboarding-status/", handleOnboardingStatus(sagaProxy))
	mux.HandleFunc("GET /api/v1/dashboard/summary", handleDashboardSummary(authProxy, projectProxy, usageProxy, auditProxy))
	mux.HandleFunc("GET /api/v1/projects", handleListProjects(authProxy, projectProxy, usageProxy))
	mux.HandleFunc("POST /api/v1/projects", handleCreateProject(authProxy, projectProxy, usageProxy, auditProxy))
	mux.HandleFunc("GET /api/v1/projects/labels", handleListLabels(authProxy, projectProxy, usageProxy))
	mux.HandleFunc("POST /api/v1/projects/labels", handleCreateLabel(authProxy, projectProxy, usageProxy))
	mux.HandleFunc("/api/v1/projects/", handleProjectSubroutes(authProxy, projectProxy, usageProxy, auditProxy))
	mux.HandleFunc("GET /api/v1/usage/current", handleCurrentUsage(authProxy, usageProxy))
	mux.HandleFunc("GET /api/v1/usage/events", handleUsageEvents(authProxy, usageProxy))
	mux.HandleFunc("GET /api/v1/billing/summary", handleBillingSummary(authProxy, billingProxy))
	mux.HandleFunc("GET /api/v1/billing/plans", handleBillingPlans(authProxy, billingProxy))
	mux.HandleFunc("GET /api/v1/billing/invoices", handleBillingInvoices(authProxy, billingProxy))
	mux.HandleFunc("POST /api/v1/billing/checkout", handleBillingCheckout(authProxy, billingProxy))
	mux.HandleFunc("POST /api/v1/billing/portal", handleBillingPortal(authProxy, billingProxy))
	mux.HandleFunc("POST /api/v1/billing/stripe/webhook", handleBillingStripeWebhook(billingProxy, usageProxy))
	mux.HandleFunc("POST /api/v1/billing/upgrade", handleBillingUpgrade(authProxy, billingProxy, usageProxy))
	mux.HandleFunc("GET /api/v1/audit/logs", handleAuditLogs(authProxy, auditProxy, usageProxy))
	mux.HandleFunc("GET /api/v1/audit/facets", handleAuditFacets(authProxy, auditProxy))

	for _, route := range mvpRoutes() {
		mux.HandleFunc(route, notImplementedHandler)
	}

	traffic := middleware.NewTrafficController(
		cfg.RateLimitEnabled,
		cfg.RateLimitRPS,
		cfg.RateLimitBurst,
		cfg.RateLimitCleanup,
		cfg.MaxInflightRequests,
	)
	handler := middleware.CorrelationID(traffic.Wrap(mux))

	return &Server{
		httpServer: &stdhttp.Server{
			Addr:              cfg.HTTPAddr,
			Handler:           handler,
			ReadHeaderTimeout: 5 * time.Second,
			ReadTimeout:       cfg.ReadTimeout,
			WriteTimeout:      cfg.WriteTimeout,
			IdleTimeout:       cfg.IdleTimeout,
		},
		logger:          logger,
		shutdownTimeout: cfg.ShutdownTimeout,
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
		shutdownCtx, cancel := context.WithTimeout(context.Background(), s.shutdownTimeout)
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

func swaggerDocsRedirectHandler(w stdhttp.ResponseWriter, r *stdhttp.Request) {
	stdhttp.Redirect(w, r, "/docs/", stdhttp.StatusPermanentRedirect)
}

func notImplementedHandler(w stdhttp.ResponseWriter, r *stdhttp.Request) {
	writeJSON(w, stdhttp.StatusNotImplemented, map[string]string{
		"code":           "NOT_IMPLEMENTED",
		"message":        "route is declared in the MVP contract but not implemented yet",
		"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
	})
}

func handleRegisterCompany(saga serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		body, ok := readObjectBody(w, r)
		if !ok {
			return
		}
		body["idempotency_key"] = r.Header.Get("Idempotency-Key")

		result, status, err := serviceJSON(r.Context(), saga, stdhttp.MethodPost, "/internal/sagas/tenant-onboarding", nil, body)
		if err != nil {
			writeUpstreamError(w, r, saga, err)
			return
		}
		writeRawJSON(w, status, result)
	}
}

func handleOnboardingStatus(saga serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		sagaID := strings.TrimPrefix(r.URL.Path, "/api/v1/auth/onboarding-status/")
		if sagaID == "" {
			writeJSON(w, stdhttp.StatusBadRequest, map[string]string{
				"code":           "VALIDATION_ERROR",
				"message":        "saga_id is required",
				"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
			})
			return
		}

		proxyServiceJSON(w, r, saga, stdhttp.MethodGet, "/internal/sagas/"+sagaID, nil, nil)
	}
}

func writeJSON(w stdhttp.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func mvpRoutes() []string {
	return []string{
		"GET /api/v1/tenants/current",
	}
}

type identity struct {
	User struct {
		ID       string `json:"id"`
		Email    string `json:"email"`
		FullName string `json:"full_name"`
	} `json:"user"`
	Tenant struct {
		ID     string `json:"id"`
		Slug   string `json:"slug"`
		Name   string `json:"name"`
		Status string `json:"status"`
	} `json:"tenant"`
	Roles []string `json:"roles"`
}

type usageSummary struct {
	TenantID string `json:"tenant_id"`
	Period   string `json:"period"`
	ResetAt  string `json:"reset_at"`
	Metrics  []struct {
		Metric       string `json:"metric"`
		CurrentUsage int64  `json:"current_usage"`
		Limit        int64  `json:"limit"`
		IsUnlimited  bool   `json:"is_unlimited"`
	} `json:"metrics"`
}

type projectStats struct {
	Total          int64 `json:"total"`
	Active         int64 `json:"active"`
	Archived       int64 `json:"archived"`
	Completed      int64 `json:"completed"`
	AtRisk         int64 `json:"at_risk"`
	Blocked        int64 `json:"blocked"`
	Overdue        int64 `json:"overdue"`
	RecentProjects []any `json:"recent_projects"`
}

type listAuditLogsResponse struct {
	Items []any `json:"items"`
}

type serviceProxy struct {
	baseURL       string
	serviceName   string
	internalToken string
	client        *stdhttp.Client
}

func newServiceProxy(baseURL, serviceName string, internalToken string, timeout time.Duration) serviceProxy {
	return serviceProxy{
		baseURL:       strings.TrimRight(baseURL, "/"),
		serviceName:   serviceName,
		internalToken: internalToken,
		client:        &stdhttp.Client{Timeout: timeout},
	}
}

func handleDashboardSummary(auth authProxy, projects serviceProxy, usage serviceProxy, audit serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}
		if err := consumeMonthlyRequest(r.Context(), r, usage, currentIdentity); err != nil {
			writeUpstreamError(w, r, usage, err)
			return
		}

		projectStatsResponse, err := readServiceJSON[projectStats](r.Context(), projects, stdhttp.MethodGet, "/internal/projects/stats", withTenantQuery(currentIdentity), nil)
		if err != nil {
			writeUpstreamError(w, r, projects, err)
			return
		}
		usageResponse, err := readServiceJSON[usageSummary](r.Context(), usage, stdhttp.MethodGet, "/internal/usage/current", withTenantQuery(currentIdentity), nil)
		if err != nil {
			writeUpstreamError(w, r, usage, err)
			return
		}
		auditLogs := []any{}
		if canReadAudit(currentIdentity) {
			auditResponse, err := readServiceJSON[listAuditLogsResponse](r.Context(), audit, stdhttp.MethodGet, "/internal/audit/logs", withTenantQuery(currentIdentity, "page_size", "6"), nil)
			if err != nil {
				writeUpstreamError(w, r, audit, err)
				return
			}
			auditLogs = auditResponse.Items
		}

		writeJSON(w, stdhttp.StatusOK, map[string]any{
			"user":            currentIdentity.User,
			"tenant":          currentIdentity.Tenant,
			"roles":           currentIdentity.Roles,
			"project_stats":   projectStatsResponse,
			"recent_projects": projectStatsResponse.RecentProjects,
			"usage":           usageResponse,
			"audit_logs":      auditLogs,
			"alerts":          dashboardAlerts(projectStatsResponse, usageResponse),
		})
	}
}

func handleListProjects(auth authProxy, projects serviceProxy, usage serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}
		if err := consumeMonthlyRequest(r.Context(), r, usage, currentIdentity); err != nil {
			writeUpstreamError(w, r, usage, err)
			return
		}
		targetQuery := r.URL.Query()
		targetQuery.Set("tenant_id", currentIdentity.Tenant.ID)
		proxyServiceJSON(w, r, projects, stdhttp.MethodGet, "/internal/projects", targetQuery, nil)
	}
}

func handleCreateProject(auth authProxy, projects serviceProxy, usage serviceProxy, audit serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}

		body, ok := readObjectBody(w, r)
		if !ok {
			return
		}
		body["tenant_id"] = currentIdentity.Tenant.ID
		body["created_by"] = currentIdentity.User.ID
		body["idempotency_key"] = r.Header.Get("Idempotency-Key")

		if exceeded, err := projectLimitExceeded(r.Context(), currentIdentity, projects, usage); err != nil {
			writeUpstreamError(w, r, usage, err)
			return
		} else if exceeded {
			writeJSON(w, stdhttp.StatusConflict, map[string]string{
				"code":           "PLAN_LIMIT_EXCEEDED",
				"message":        "The current plan does not allow more active projects.",
				"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
			})
			return
		}
		if err := consumeMonthlyRequest(r.Context(), r, usage, currentIdentity); err != nil {
			writeUpstreamError(w, r, usage, err)
			return
		}

		project, status, err := serviceJSON(r.Context(), projects, stdhttp.MethodPost, "/internal/projects", nil, body)
		if err != nil {
			writeUpstreamError(w, r, projects, err)
			return
		}
		if status >= 400 {
			writeRawJSON(w, status, project)
			return
		}

		projectID := stringFromMap(project, "id")
		_ = postServiceJSON(r.Context(), usage, "/internal/usage/increment", map[string]any{
			"tenant_id": currentIdentity.Tenant.ID,
			"metric":    "projects",
			"amount":    1,
			"source":    "project-service",
			"source_id": projectID,
		})
		_ = appendAudit(r.Context(), audit, currentIdentity, "PROJECT_CREATED", "project", projectID, project)
		writeRawJSON(w, stdhttp.StatusCreated, project)
	}
}

func handleProjectSubroutes(auth authProxy, projects serviceProxy, usage serviceProxy, audit serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}
		if err := consumeMonthlyRequest(r.Context(), r, usage, currentIdentity); err != nil {
			writeUpstreamError(w, r, usage, err)
			return
		}

		parts := splitPath(strings.TrimPrefix(r.URL.Path, "/api/v1/projects/"))
		if len(parts) == 0 {
			writeJSON(w, stdhttp.StatusNotFound, map[string]string{"code": "NOT_FOUND", "message": "Project route was not found.", "correlation_id": middleware.CorrelationIDFromContext(r.Context())})
			return
		}

		targetPath := "/internal/projects/" + strings.Join(parts, "/")
		switch r.Method {
		case stdhttp.MethodGet:
			query := r.URL.Query()
			query.Set("tenant_id", currentIdentity.Tenant.ID)
			proxyServiceJSON(w, r, projects, stdhttp.MethodGet, targetPath, query, nil)
		case stdhttp.MethodPatch:
			body, ok := readObjectBody(w, r)
			if !ok {
				return
			}
			body["tenant_id"] = currentIdentity.Tenant.ID
			body["actor_user_id"] = currentIdentity.User.ID
			project, status, err := serviceJSON(r.Context(), projects, stdhttp.MethodPatch, targetPath, nil, body)
			if err != nil {
				writeUpstreamError(w, r, projects, err)
				return
			}
			if status < 400 {
				_ = appendAudit(r.Context(), audit, currentIdentity, "PROJECT_UPDATED", "project", parts[0], project)
			}
			writeRawJSON(w, status, project)
		case stdhttp.MethodPost:
			body, _ := readOptionalObjectBody(r)
			if body == nil {
				body = map[string]any{}
			}
			body["tenant_id"] = currentIdentity.Tenant.ID
			body["actor_user_id"] = currentIdentity.User.ID
			result, status, err := serviceJSON(r.Context(), projects, stdhttp.MethodPost, targetPath, url.Values{
				"tenant_id":     []string{currentIdentity.Tenant.ID},
				"actor_user_id": []string{currentIdentity.User.ID},
			}, body)
			if err != nil {
				writeUpstreamError(w, r, projects, err)
				return
			}
			if status < 400 {
				action := auditActionForProjectSubroute(parts)
				_ = appendAudit(r.Context(), audit, currentIdentity, action, "project", parts[0], result)
				if len(parts) > 1 && parts[1] == "archive" {
					_ = postServiceJSON(r.Context(), usage, "/internal/usage/increment", map[string]any{
						"tenant_id": currentIdentity.Tenant.ID,
						"metric":    "projects",
						"amount":    -1,
						"source":    "project-service",
						"source_id": parts[0],
					})
				}
				if len(parts) > 1 && parts[1] == "restore" {
					_ = postServiceJSON(r.Context(), usage, "/internal/usage/increment", map[string]any{
						"tenant_id": currentIdentity.Tenant.ID,
						"metric":    "projects",
						"amount":    1,
						"source":    "project-service",
						"source_id": parts[0],
					})
				}
			}
			writeRawJSON(w, status, result)
		default:
			writeJSON(w, stdhttp.StatusMethodNotAllowed, map[string]string{"code": "METHOD_NOT_ALLOWED", "message": "Method is not allowed.", "correlation_id": middleware.CorrelationIDFromContext(r.Context())})
		}
	}
}

func handleListLabels(auth authProxy, projects serviceProxy, usage serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}
		if err := consumeMonthlyRequest(r.Context(), r, usage, currentIdentity); err != nil {
			writeUpstreamError(w, r, usage, err)
			return
		}
		proxyServiceJSON(w, r, projects, stdhttp.MethodGet, "/internal/projects/labels", withTenantQuery(currentIdentity), nil)
	}
}

func handleCreateLabel(auth authProxy, projects serviceProxy, usage serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}
		if err := consumeMonthlyRequest(r.Context(), r, usage, currentIdentity); err != nil {
			writeUpstreamError(w, r, usage, err)
			return
		}
		body, ok := readObjectBody(w, r)
		if !ok {
			return
		}
		body["tenant_id"] = currentIdentity.Tenant.ID
		proxyServiceJSON(w, r, projects, stdhttp.MethodPost, "/internal/projects/labels", nil, body)
	}
}

func handleCurrentUsage(auth authProxy, usage serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}
		proxyServiceJSON(w, r, usage, stdhttp.MethodGet, "/internal/usage/current", withTenantQuery(currentIdentity), nil)
	}
}

func handleUsageEvents(auth authProxy, usage serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}
		query := r.URL.Query()
		query.Set("tenant_id", currentIdentity.Tenant.ID)
		proxyServiceJSON(w, r, usage, stdhttp.MethodGet, "/internal/usage/events", query, nil)
	}
}

func handleBillingSummary(auth authProxy, billing serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}
		proxyServiceJSON(w, r, billing, stdhttp.MethodGet, "/internal/billing/summary", withTenantQuery(currentIdentity), nil)
	}
}

func handleBillingPlans(auth authProxy, billing serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		_, ok := authenticate(w, r, auth)
		if !ok {
			return
		}
		proxyServiceJSON(w, r, billing, stdhttp.MethodGet, "/internal/billing/plans", nil, nil)
	}
}

func handleBillingInvoices(auth authProxy, billing serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}
		query := r.URL.Query()
		query.Set("tenant_id", currentIdentity.Tenant.ID)
		proxyServiceJSON(w, r, billing, stdhttp.MethodGet, "/internal/billing/invoices", query, nil)
	}
}

func handleBillingCheckout(auth authProxy, billing serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}

		body, ok := readObjectBody(w, r)
		if !ok {
			return
		}
		body["tenant_id"] = currentIdentity.Tenant.ID
		body["changed_by"] = currentIdentity.User.ID
		body["customer_email"] = currentIdentity.User.Email
		body["idempotency_key"] = r.Header.Get("Idempotency-Key")

		result, status, err := serviceJSON(r.Context(), billing, stdhttp.MethodPost, "/internal/billing/checkout", nil, body)
		if err != nil {
			writeUpstreamError(w, r, billing, err)
			return
		}

		writeRawJSON(w, status, result)
	}
}

func handleBillingPortal(auth authProxy, billing serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}

		result, status, err := serviceJSON(r.Context(), billing, stdhttp.MethodPost, "/internal/billing/portal", nil, map[string]any{
			"tenant_id":       currentIdentity.Tenant.ID,
			"idempotency_key": r.Header.Get("Idempotency-Key"),
		})
		if err != nil {
			writeUpstreamError(w, r, billing, err)
			return
		}

		writeRawJSON(w, status, result)
	}
}

func handleBillingStripeWebhook(billing serviceProxy, usage serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		body, err := io.ReadAll(r.Body)
		if err != nil {
			writeJSON(w, stdhttp.StatusBadRequest, map[string]string{
				"code":           "VALIDATION_ERROR",
				"message":        "Stripe webhook body is invalid.",
				"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
			})
			return
		}
		defer r.Body.Close()

		result, status, err := serviceRawJSON(r.Context(), billing, stdhttp.MethodPost, "/internal/billing/stripe/webhook", body, map[string]string{
			"Content-Type":     r.Header.Get("Content-Type"),
			"Stripe-Signature": r.Header.Get("Stripe-Signature"),
		})
		if err != nil {
			writeUpstreamError(w, r, billing, err)
			return
		}

		if status < 400 && boolFromMap(result, "planChanged") {
			tenantID := stringFromMap(result, "tenantId")
			planCode := stringFromMap(result, "planCode")
			if tenantID != "" && planCode != "" {
				_, syncStatus, syncErr := serviceJSON(r.Context(), usage, stdhttp.MethodPost, "/internal/usage/plan-limits/sync", nil, map[string]any{
					"tenant_id": tenantID,
					"plan_code": planCode,
				})
				result["usageSynced"] = syncErr == nil && syncStatus < 400
			}
		}

		writeRawJSON(w, status, result)
	}
}

func handleBillingUpgrade(auth authProxy, billing serviceProxy, usage serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}

		body, ok := readObjectBody(w, r)
		if !ok {
			return
		}
		body["tenant_id"] = currentIdentity.Tenant.ID
		body["changed_by"] = currentIdentity.User.ID
		body["idempotency_key"] = r.Header.Get("Idempotency-Key")

		result, status, err := serviceJSON(r.Context(), billing, stdhttp.MethodPost, "/internal/billing/upgrade", nil, body)
		if err != nil {
			writeUpstreamError(w, r, billing, err)
			return
		}
		if status >= 400 {
			writeRawJSON(w, status, result)
			return
		}

		planCode := stringFromMap(result, "newPlanCode")
		if planCode == "" {
			planCode = stringFromAny(body["target_plan_code"])
		}
		if planCode != "" {
			if _, syncStatus, syncErr := serviceJSON(r.Context(), usage, stdhttp.MethodPost, "/internal/usage/plan-limits/sync", nil, map[string]any{
				"tenant_id": currentIdentity.Tenant.ID,
				"plan_code": planCode,
			}); syncErr != nil || syncStatus >= 400 {
				writeJSON(w, stdhttp.StatusServiceUnavailable, map[string]any{
					"code":           "USAGE_PLAN_SYNC_FAILED",
					"message":        "The billing plan was updated, but usage limits could not be synchronized yet. Retry the same upgrade request.",
					"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
					"billing":        result,
				})
				return
			}
		}

		writeRawJSON(w, stdhttp.StatusOK, result)
	}
}

func handleAuditLogs(auth authProxy, audit serviceProxy, usage serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}
		if !requireAuditReadAccess(w, r, currentIdentity) {
			return
		}
		if err := consumeMonthlyRequest(r.Context(), r, usage, currentIdentity); err != nil {
			writeUpstreamError(w, r, usage, err)
			return
		}
		query, queryErr := sanitizeAuditLogsQuery(r.URL.Query(), currentIdentity.Tenant.ID)
		if queryErr != nil {
			writeJSON(w, queryErr.status, map[string]string{
				"code":           queryErr.code,
				"message":        queryErr.message,
				"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
			})
			return
		}
		proxyServiceJSON(w, r, audit, stdhttp.MethodGet, "/internal/audit/logs", query, nil)
	}
}

func handleAuditFacets(auth authProxy, audit serviceProxy) stdhttp.HandlerFunc {
	return func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		currentIdentity, ok := authenticate(w, r, auth)
		if !ok {
			return
		}
		if !requireAuditReadAccess(w, r, currentIdentity) {
			return
		}
		query, queryErr := sanitizeAuditFacetsQuery(r.URL.Query(), currentIdentity.Tenant.ID)
		if queryErr != nil {
			writeJSON(w, queryErr.status, map[string]string{
				"code":           queryErr.code,
				"message":        queryErr.message,
				"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
			})
			return
		}
		proxyServiceJSON(w, r, audit, stdhttp.MethodGet, "/internal/audit/facets", query, nil)
	}
}

type authProxy struct {
	baseURL       string
	internalToken string
	client        *stdhttp.Client
}

func newAuthProxy(baseURL string, internalToken string, timeout time.Duration) authProxy {
	return authProxy{
		baseURL:       strings.TrimRight(baseURL, "/"),
		internalToken: internalToken,
		client:        &stdhttp.Client{Timeout: timeout},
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
	if p.internalToken != "" {
		request.Header.Set("X-Internal-Service-Token", p.internalToken)
	}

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

func authenticate(w stdhttp.ResponseWriter, r *stdhttp.Request, auth authProxy) (identity, bool) {
	authorization := r.Header.Get("Authorization")
	if authorization == "" {
		writeJSON(w, stdhttp.StatusUnauthorized, map[string]string{
			"code":           "UNAUTHORIZED",
			"message":        "Authentication is required.",
			"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
		})
		return identity{}, false
	}

	request, err := stdhttp.NewRequestWithContext(r.Context(), stdhttp.MethodGet, auth.baseURL+"/internal/auth/me", nil)
	if err != nil {
		writeJSON(w, stdhttp.StatusInternalServerError, map[string]string{
			"code":           "GATEWAY_AUTH_ERROR",
			"message":        "failed to create identity request",
			"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
		})
		return identity{}, false
	}
	request.Header.Set("Authorization", authorization)
	request.Header.Set("X-Correlation-Id", middleware.CorrelationIDFromContext(r.Context()))
	if auth.internalToken != "" {
		request.Header.Set("X-Internal-Service-Token", auth.internalToken)
	}

	response, err := auth.client.Do(request)
	if err != nil {
		writeJSON(w, stdhttp.StatusServiceUnavailable, map[string]string{
			"code":           "AUTH_SERVICE_UNAVAILABLE",
			"message":        "authentication service is unavailable",
			"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
		})
		return identity{}, false
	}
	defer response.Body.Close()

	if response.StatusCode != stdhttp.StatusOK {
		w.Header().Set("Content-Type", response.Header.Get("Content-Type"))
		w.WriteHeader(response.StatusCode)
		_, _ = io.Copy(w, response.Body)
		return identity{}, false
	}

	var currentIdentity identity
	if err := json.NewDecoder(response.Body).Decode(&currentIdentity); err != nil {
		writeJSON(w, stdhttp.StatusUnauthorized, map[string]string{
			"code":           "UNAUTHORIZED",
			"message":        "Session payload is invalid.",
			"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
		})
		return identity{}, false
	}
	return currentIdentity, true
}

func readServiceJSON[T any](ctx context.Context, proxy serviceProxy, method, path string, query url.Values, body any) (T, error) {
	var zero T
	responseBody, status, err := serviceJSON(ctx, proxy, method, path, query, body)
	if err != nil {
		return zero, err
	}
	if status >= 400 {
		return zero, serviceError{status: status, body: responseBody}
	}

	payload, err := json.Marshal(responseBody)
	if err != nil {
		return zero, err
	}
	var value T
	if err := json.Unmarshal(payload, &value); err != nil {
		return zero, err
	}
	return value, nil
}

func proxyServiceJSON(w stdhttp.ResponseWriter, r *stdhttp.Request, proxy serviceProxy, method, path string, query url.Values, body any) {
	responseBody, status, err := serviceJSON(r.Context(), proxy, method, path, query, body)
	if err != nil {
		writeUpstreamError(w, r, proxy, err)
		return
	}
	writeRawJSON(w, status, responseBody)
}

func serviceJSON(ctx context.Context, proxy serviceProxy, method, path string, query url.Values, body any) (map[string]any, int, error) {
	var requestBody io.Reader
	if body != nil {
		payload, err := json.Marshal(body)
		if err != nil {
			return nil, 0, err
		}
		requestBody = bytes.NewReader(payload)
	}

	targetURL := proxy.baseURL + path
	if len(query) > 0 {
		targetURL += "?" + query.Encode()
	}
	request, err := stdhttp.NewRequestWithContext(ctx, method, targetURL, requestBody)
	if err != nil {
		return nil, 0, err
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("X-Correlation-Id", middleware.CorrelationIDFromContext(ctx))
	if proxy.internalToken != "" {
		request.Header.Set("X-Internal-Service-Token", proxy.internalToken)
	}

	response, err := proxy.client.Do(request)
	if err != nil {
		return nil, 0, err
	}
	defer response.Body.Close()

	if response.StatusCode == stdhttp.StatusNoContent {
		return map[string]any{}, response.StatusCode, nil
	}

	var responseBody map[string]any
	if err := json.NewDecoder(response.Body).Decode(&responseBody); err != nil {
		return nil, 0, err
	}
	return responseBody, response.StatusCode, nil
}

func serviceRawJSON(ctx context.Context, proxy serviceProxy, method, path string, body []byte, headers map[string]string) (map[string]any, int, error) {
	request, err := stdhttp.NewRequestWithContext(ctx, method, proxy.baseURL+path, bytes.NewReader(body))
	if err != nil {
		return nil, 0, err
	}
	request.Header.Set("X-Correlation-Id", middleware.CorrelationIDFromContext(ctx))
	for key, value := range headers {
		if value != "" {
			request.Header.Set(key, value)
		}
	}
	if proxy.internalToken != "" {
		request.Header.Set("X-Internal-Service-Token", proxy.internalToken)
	}

	response, err := proxy.client.Do(request)
	if err != nil {
		return nil, 0, err
	}
	defer response.Body.Close()

	if response.StatusCode == stdhttp.StatusNoContent {
		return map[string]any{}, response.StatusCode, nil
	}

	var responseBody map[string]any
	if err := json.NewDecoder(response.Body).Decode(&responseBody); err != nil {
		return nil, 0, err
	}
	return responseBody, response.StatusCode, nil
}

func postServiceJSON(ctx context.Context, proxy serviceProxy, path string, body any) error {
	_, status, err := serviceJSON(ctx, proxy, stdhttp.MethodPost, path, nil, body)
	if err != nil {
		return err
	}
	if status >= 400 {
		return serviceError{status: status}
	}
	return nil
}

func readObjectBody(w stdhttp.ResponseWriter, r *stdhttp.Request) (map[string]any, bool) {
	body, err := readOptionalObjectBody(r)
	if err != nil {
		writeJSON(w, stdhttp.StatusBadRequest, map[string]string{
			"code":           "VALIDATION_ERROR",
			"message":        "Request body is invalid.",
			"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
		})
		return nil, false
	}
	if body == nil {
		body = map[string]any{}
	}
	return body, true
}

func readOptionalObjectBody(r *stdhttp.Request) (map[string]any, error) {
	defer r.Body.Close()
	if r.Body == nil {
		return nil, nil
	}
	var body map[string]any
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		if errors.Is(err, io.EOF) {
			return nil, nil
		}
		return nil, err
	}
	return body, nil
}

func writeRawJSON(w stdhttp.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func writeUpstreamError(w stdhttp.ResponseWriter, r *stdhttp.Request, proxy serviceProxy, err error) {
	var upstream serviceError
	if errors.As(err, &upstream) {
		writeRawJSON(w, upstream.status, upstream.body)
		return
	}

	writeJSON(w, stdhttp.StatusServiceUnavailable, map[string]string{
		"code":           strings.ToUpper(strings.ReplaceAll(proxy.serviceName, "-", "_")) + "_UNAVAILABLE",
		"message":        proxy.serviceName + " is unavailable",
		"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
	})
}

type serviceError struct {
	status int
	body   map[string]any
}

func (e serviceError) Error() string {
	return "upstream service returned an error"
}

func withTenantQuery(currentIdentity identity, extras ...string) url.Values {
	query := url.Values{}
	query.Set("tenant_id", currentIdentity.Tenant.ID)
	for i := 0; i+1 < len(extras); i += 2 {
		query.Set(extras[i], extras[i+1])
	}
	return query
}

func projectLimitExceeded(ctx context.Context, currentIdentity identity, projects serviceProxy, usage serviceProxy) (bool, error) {
	stats, err := readServiceJSON[projectStats](ctx, projects, stdhttp.MethodGet, "/internal/projects/stats", withTenantQuery(currentIdentity), nil)
	if err != nil {
		return false, err
	}
	currentUsage, err := readServiceJSON[usageSummary](ctx, usage, stdhttp.MethodGet, "/internal/usage/current", withTenantQuery(currentIdentity), nil)
	if err != nil {
		return false, err
	}
	for _, metric := range currentUsage.Metrics {
		if strings.EqualFold(metric.Metric, "projects") && !metric.IsUnlimited && metric.Limit > 0 {
			return stats.Active >= metric.Limit, nil
		}
	}
	return false, nil
}

func appendAudit(ctx context.Context, audit serviceProxy, currentIdentity identity, action, entityType, entityID string, metadata any) error {
	return postServiceJSON(ctx, audit, "/internal/audit/logs", map[string]any{
		"tenant_id":      currentIdentity.Tenant.ID,
		"actor_user_id":  currentIdentity.User.ID,
		"action":         action,
		"entity_type":    entityType,
		"entity_id":      entityID,
		"metadata":       metadata,
		"correlation_id": middleware.CorrelationIDFromContext(ctx),
		"trace_id":       "",
	})
}

func auditActionForProjectSubroute(parts []string) string {
	if len(parts) < 2 {
		return "PROJECT_UPDATED"
	}
	switch parts[1] {
	case "archive":
		return "PROJECT_ARCHIVED"
	case "restore":
		return "PROJECT_RESTORED"
	case "tasks":
		return "PROJECT_TASK_CHANGED"
	case "notes":
		return "PROJECT_NOTE_CREATED"
	case "members":
		return "PROJECT_MEMBER_ASSIGNED"
	default:
		return "PROJECT_UPDATED"
	}
}

func dashboardAlerts(stats projectStats, usage usageSummary) []map[string]any {
	alerts := make([]map[string]any, 0)
	if stats.Blocked > 0 {
		alerts = append(alerts, map[string]any{
			"code":     "BLOCKED_PROJECTS",
			"severity": "CRITICAL",
			"message":  "There are blocked projects that need attention.",
			"count":    stats.Blocked,
		})
	}
	if stats.AtRisk > 0 {
		alerts = append(alerts, map[string]any{
			"code":     "AT_RISK_PROJECTS",
			"severity": "WARNING",
			"message":  "There are projects marked at risk.",
			"count":    stats.AtRisk,
		})
	}
	if stats.Overdue > 0 {
		alerts = append(alerts, map[string]any{
			"code":     "OVERDUE_PROJECTS",
			"severity": "WARNING",
			"message":  "There are active projects past their due date.",
			"count":    stats.Overdue,
		})
	}
	for _, metric := range usage.Metrics {
		if !metric.IsUnlimited && metric.Limit > 0 && metric.CurrentUsage*100/metric.Limit >= 80 {
			alerts = append(alerts, map[string]any{
				"code":     "USAGE_THRESHOLD",
				"severity": "WARNING",
				"message":  "A usage metric is above 80 percent.",
				"metric":   metric.Metric,
			})
		}
	}
	return alerts
}

func stringFromMap(value map[string]any, key string) string {
	if raw, ok := value[key].(string); ok {
		return raw
	}
	return ""
}

func boolFromMap(value map[string]any, key string) bool {
	if raw, ok := value[key].(bool); ok {
		return raw
	}
	return false
}

func splitPath(path string) []string {
	parts := strings.Split(strings.Trim(path, "/"), "/")
	if len(parts) == 1 && parts[0] == "" {
		return nil
	}
	return parts
}

func consumeMonthlyRequest(ctx context.Context, r *stdhttp.Request, usage serviceProxy, currentIdentity identity) error {
	responseBody, status, err := serviceJSON(ctx, usage, stdhttp.MethodPost, "/internal/usage/consume", nil, map[string]any{
		"tenant_id": currentIdentity.Tenant.ID,
		"metric":    "monthly_requests",
		"amount":    1,
		"source":    r.Method + " " + r.URL.Path,
		"source_id": middleware.CorrelationIDFromContext(ctx),
	})
	if err != nil {
		return err
	}
	if status >= 400 {
		return serviceError{status: status, body: responseBody}
	}
	return nil
}

func stringFromAny(value any) string {
	if raw, ok := value.(string); ok {
		return raw
	}
	return ""
}

type gatewayValidationError struct {
	status  int
	code    string
	message string
}

func requireAuditReadAccess(w stdhttp.ResponseWriter, r *stdhttp.Request, currentIdentity identity) bool {
	if canReadAudit(currentIdentity) {
		return true
	}

	writeJSON(w, stdhttp.StatusForbidden, map[string]string{
		"code":           "FORBIDDEN",
		"message":        "The current role cannot access the audit trail.",
		"correlation_id": middleware.CorrelationIDFromContext(r.Context()),
	})
	return false
}

func canReadAudit(currentIdentity identity) bool {
	return hasAnyRole(currentIdentity.Roles, "OWNER", "ADMIN", "READ_ONLY")
}

func hasAnyRole(roles []string, expected ...string) bool {
	if len(expected) == 0 {
		return false
	}

	for _, role := range roles {
		for _, candidate := range expected {
			if role == candidate {
				return true
			}
		}
	}

	return false
}

func sanitizeAuditLogsQuery(source url.Values, tenantID string) (url.Values, *gatewayValidationError) {
	return sanitizeAuditQuery(source, tenantID, map[string]struct{}{
		"page_size":        {},
		"cursor":           {},
		"action":           {},
		"entity_type":      {},
		"entity_id":        {},
		"actor_user_id":    {},
		"correlation_id":   {},
		"trace_id":         {},
		"ingestion_source": {},
		"from":             {},
		"to":               {},
	})
}

func sanitizeAuditFacetsQuery(source url.Values, tenantID string) (url.Values, *gatewayValidationError) {
	return sanitizeAuditQuery(source, tenantID, map[string]struct{}{
		"from": {},
		"to":   {},
	})
}

func sanitizeAuditQuery(source url.Values, tenantID string, allowed map[string]struct{}) (url.Values, *gatewayValidationError) {
	if source.Has("tenant_id") {
		return nil, &gatewayValidationError{
			status:  400,
			code:    "VALIDATION_ERROR",
			message: "tenant_id is not a supported public query parameter.",
		}
	}

	query := url.Values{}
	query.Set("tenant_id", tenantID)

	for key, values := range source {
		if _, ok := allowed[key]; !ok {
			return nil, &gatewayValidationError{
				status:  400,
				code:    "VALIDATION_ERROR",
				message: key + " is not a supported public query parameter.",
			}
		}
		for _, value := range values {
			query.Add(key, value)
		}
	}

	return query, nil
}
