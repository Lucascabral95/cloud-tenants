package httpserver

import (
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"reflect"
	"testing"

	"github.com/lucas/cloud-tenants/apps/gateway/internal/config"
)

func TestNewServerRegistersSwaggerDocumentationRoutes(t *testing.T) {
	server := NewServer(config.Config{ServiceName: "gateway"}, slog.New(slog.NewTextHandler(io.Discard, nil)))

	request := httptest.NewRequest(http.MethodGet, "/docs/doc.json", nil)
	recorder := httptest.NewRecorder()

	server.httpServer.Handler.ServeHTTP(recorder, request)

	response := recorder.Result()
	defer response.Body.Close()

	if response.StatusCode != http.StatusOK {
		t.Fatalf("expected status 200, got %d", response.StatusCode)
	}
	if contentType := response.Header.Get("Content-Type"); contentType != "application/json; charset=utf-8" {
		t.Fatalf("unexpected content type %q", contentType)
	}
	body, err := io.ReadAll(response.Body)
	if err != nil {
		t.Fatalf("failed to read response body: %v", err)
	}

	var swaggerDocument map[string]any
	if err := json.Unmarshal(body, &swaggerDocument); err != nil {
		t.Fatalf("expected generated Swagger document to be valid JSON: %v", err)
	}
	info, ok := swaggerDocument["info"].(map[string]any)
	if !ok {
		t.Fatalf("expected generated Swagger document to include info")
	}
	if title := info["title"]; title != "CloudTenants Gateway API" {
		t.Fatalf("expected generated Swagger title, got %#v", title)
	}
}

func TestSwaggerDocumentationUIIsServed(t *testing.T) {
	server := NewServer(config.Config{ServiceName: "gateway"}, slog.New(slog.NewTextHandler(io.Discard, nil)))

	request := httptest.NewRequest(http.MethodGet, "/docs/index.html", nil)
	recorder := httptest.NewRecorder()

	server.httpServer.Handler.ServeHTTP(recorder, request)

	response := recorder.Result()
	defer response.Body.Close()

	if response.StatusCode != http.StatusOK {
		t.Fatalf("expected status 200, got %d", response.StatusCode)
	}
	body, err := io.ReadAll(response.Body)
	if err != nil {
		t.Fatalf("failed to read response body: %v", err)
	}
	if !bytes.Contains(body, []byte("doc.json")) {
		t.Fatalf("expected Swagger UI to load the generated Swagger endpoint")
	}
	if !bytes.Contains(body, []byte("SwaggerUIBundle")) {
		t.Fatalf("expected Swagger UI assets to be referenced")
	}
}

func TestRequireAuditReadAccessAllowsPrivilegedRoles(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "/api/v1/audit/logs", nil)
	recorder := httptest.NewRecorder()
	currentIdentity := identity{
		Roles: []string{"OWNER"},
	}

	allowed := requireAuditReadAccess(recorder, request, currentIdentity)

	if !allowed {
		t.Fatalf("expected audit access to be allowed for OWNER")
	}
	if recorder.Code != http.StatusOK {
		t.Fatalf("expected response recorder to stay untouched, got status %d", recorder.Code)
	}
}

func TestRequireAuditReadAccessRejectsNonPrivilegedRoles(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "/api/v1/audit/logs", nil)
	recorder := httptest.NewRecorder()
	currentIdentity := identity{
		Roles: []string{"MEMBER"},
	}

	allowed := requireAuditReadAccess(recorder, request, currentIdentity)

	if allowed {
		t.Fatalf("expected audit access to be rejected for MEMBER")
	}
	if recorder.Code != http.StatusForbidden {
		t.Fatalf("expected forbidden response, got %d", recorder.Code)
	}
}

func TestSanitizeAuditLogsQueryInjectsTenantIDAndPreservesAllowedFilters(t *testing.T) {
	query, validationError := sanitizeAuditLogsQuery(
		url.Values{
			"page_size":      []string{"25"},
			"action":         []string{"PROJECT_CREATED"},
			"correlation_id": []string{"corr-123"},
		},
		"tenant-1",
	)

	if validationError != nil {
		t.Fatalf("expected query to be accepted, got %s", validationError.message)
	}
	if actual := query.Get("tenant_id"); actual != "tenant-1" {
		t.Fatalf("expected tenant_id to be injected, got %q", actual)
	}
	if actual := query.Get("page_size"); actual != "25" {
		t.Fatalf("expected page_size to be preserved, got %q", actual)
	}
	if actual := query.Get("action"); actual != "PROJECT_CREATED" {
		t.Fatalf("expected action to be preserved, got %q", actual)
	}
	if actual := query.Get("correlation_id"); actual != "corr-123" {
		t.Fatalf("expected correlation_id to be preserved, got %q", actual)
	}
}

func TestSanitizeAuditLogsQueryRejectsTenantIDFromPublicQuery(t *testing.T) {
	_, validationError := sanitizeAuditLogsQuery(
		url.Values{
			"tenant_id": []string{"tenant-2"},
		},
		"tenant-1",
	)

	if validationError == nil {
		t.Fatalf("expected tenant_id override to be rejected")
	}
	if validationError.status != http.StatusBadRequest {
		t.Fatalf("expected bad request, got %d", validationError.status)
	}
	if validationError.code != "VALIDATION_ERROR" {
		t.Fatalf("expected validation error code, got %q", validationError.code)
	}
}

func TestSanitizeAuditFacetsQueryRejectsUnsupportedFilters(t *testing.T) {
	_, validationError := sanitizeAuditFacetsQuery(
		url.Values{
			"page_size": []string{"10"},
		},
		"tenant-1",
	)

	if validationError == nil {
		t.Fatalf("expected unsupported parameter to be rejected")
	}
	if validationError.message != "page_size is not a supported public query parameter." {
		t.Fatalf("unexpected validation error message: %q", validationError.message)
	}
}

func TestAuditActionForProjectSubroute(t *testing.T) {
	testCases := []struct {
		name     string
		parts    []string
		expected string
	}{
		{name: "archive", parts: []string{"project-id", "archive"}, expected: "PROJECT_ARCHIVED"},
		{name: "restore", parts: []string{"project-id", "restore"}, expected: "PROJECT_RESTORED"},
		{name: "tasks", parts: []string{"project-id", "tasks"}, expected: "PROJECT_TASK_CHANGED"},
		{name: "notes", parts: []string{"project-id", "notes"}, expected: "PROJECT_NOTE_CREATED"},
		{name: "members", parts: []string{"project-id", "members"}, expected: "PROJECT_MEMBER_ASSIGNED"},
		{name: "default for unknown subroute", parts: []string{"project-id", "unknown"}, expected: "PROJECT_UPDATED"},
		{name: "default for short path", parts: []string{"project-id"}, expected: "PROJECT_UPDATED"},
	}

	for _, testCase := range testCases {
		testCase := testCase
		t.Run(testCase.name, func(t *testing.T) {
			actual := auditActionForProjectSubroute(testCase.parts)
			if actual != testCase.expected {
				t.Fatalf("expected action %q, got %q", testCase.expected, actual)
			}
		})
	}
}

func TestWithTenantQueryIncludesTenantAndExtras(t *testing.T) {
	currentIdentity := identity{}
	currentIdentity.Tenant.ID = "tenant-123"

	query := withTenantQuery(currentIdentity, "page_size", "25", "action", "PROJECT_CREATED")

	expected := url.Values{
		"tenant_id": {"tenant-123"},
		"page_size": {"25"},
		"action":    {"PROJECT_CREATED"},
	}
	if !reflect.DeepEqual(query, expected) {
		t.Fatalf("unexpected query values: %#v", query)
	}
}

func TestDashboardAlertsIncludesProjectAndUsageSignals(t *testing.T) {
	stats := projectStats{
		Blocked: 2,
		AtRisk:  1,
		Overdue: 3,
	}
	usage := usageSummary{
		Metrics: []struct {
			Metric       string "json:\"metric\""
			CurrentUsage int64  "json:\"current_usage\""
			Limit        int64  "json:\"limit\""
			IsUnlimited  bool   "json:\"is_unlimited\""
		}{
			{
				Metric:       "monthly_requests",
				CurrentUsage: 800,
				Limit:        1000,
				IsUnlimited:  false,
			},
			{
				Metric:       "projects",
				CurrentUsage: 4,
				Limit:        0,
				IsUnlimited:  true,
			},
		},
	}

	alerts := dashboardAlerts(stats, usage)
	if len(alerts) != 4 {
		t.Fatalf("expected 4 alerts, got %d", len(alerts))
	}

	assertContainsAlert(t, alerts, "BLOCKED_PROJECTS")
	assertContainsAlert(t, alerts, "AT_RISK_PROJECTS")
	assertContainsAlert(t, alerts, "OVERDUE_PROJECTS")
	assertContainsAlert(t, alerts, "USAGE_THRESHOLD")
}

func TestReadOptionalObjectBody(t *testing.T) {
	t.Run("returns nil for empty body", func(t *testing.T) {
		request := httptest.NewRequest(http.MethodPost, "/api/v1/projects", nil)
		request.Body = io.NopCloser(bytes.NewReader(nil))

		body, err := readOptionalObjectBody(request)
		if err != nil {
			t.Fatalf("expected empty body to be accepted, got error %v", err)
		}
		if body != nil {
			t.Fatalf("expected nil body for empty payload")
		}
	})

	t.Run("parses object body", func(t *testing.T) {
		request := httptest.NewRequest(http.MethodPost, "/api/v1/projects", bytes.NewBufferString(`{"name":"Platform"}`))

		body, err := readOptionalObjectBody(request)
		if err != nil {
			t.Fatalf("expected valid json to be parsed, got error %v", err)
		}
		if body["name"] != "Platform" {
			t.Fatalf("expected parsed name field, got %#v", body["name"])
		}
	})

	t.Run("rejects invalid json body", func(t *testing.T) {
		request := httptest.NewRequest(http.MethodPost, "/api/v1/projects", bytes.NewBufferString(`{"name":`))

		_, err := readOptionalObjectBody(request)
		if err == nil {
			t.Fatal("expected invalid json to return an error")
		}
	})
}

func assertContainsAlert(t *testing.T, alerts []map[string]any, code string) {
	t.Helper()
	for _, alert := range alerts {
		if alertCode, ok := alert["code"].(string); ok && alertCode == code {
			return
		}
	}
	t.Fatalf("expected alert with code %q", code)
}
