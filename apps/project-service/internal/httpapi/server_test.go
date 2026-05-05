package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
)

func TestSplitPath(t *testing.T) {
	testCases := []struct {
		name     string
		input    string
		expected []string
	}{
		{name: "empty path", input: "", expected: nil},
		{name: "root slash", input: "/", expected: nil},
		{name: "single segment", input: "project-id", expected: []string{"project-id"}},
		{name: "nested segments", input: "/project-id/tasks/task-1/", expected: []string{"project-id", "tasks", "task-1"}},
	}

	for _, testCase := range testCases {
		testCase := testCase
		t.Run(testCase.name, func(t *testing.T) {
			actual := splitPath(testCase.input)
			if !reflect.DeepEqual(actual, testCase.expected) {
				t.Fatalf("expected %v, got %v", testCase.expected, actual)
			}
		})
	}
}

func TestReadIntFallback(t *testing.T) {
	if value := readInt("", 100); value != 100 {
		t.Fatalf("expected fallback for empty value, got %d", value)
	}
	if value := readInt("invalid", 100); value != 100 {
		t.Fatalf("expected fallback for invalid value, got %d", value)
	}
	if value := readInt("50", 100); value != 50 {
		t.Fatalf("expected parsed value 50, got %d", value)
	}
}

func TestFirstNonEmpty(t *testing.T) {
	if value := firstNonEmpty("", "", "fallback", "ignored"); value != "fallback" {
		t.Fatalf("expected fallback value, got %q", value)
	}
	if value := firstNonEmpty("", ""); value != "" {
		t.Fatalf("expected empty string when no values are provided, got %q", value)
	}
}

func TestWriteStoreError(t *testing.T) {
	testCases := []struct {
		name           string
		err            error
		expectedStatus int
		expectedCode   string
	}{
		{name: "not found", err: ErrNotFound, expectedStatus: http.StatusNotFound, expectedCode: "NOT_FOUND"},
		{name: "duplicate project", err: ErrDuplicateProject, expectedStatus: http.StatusConflict, expectedCode: "PROJECT_ALREADY_EXISTS"},
		{name: "duplicate label", err: ErrDuplicateLabel, expectedStatus: http.StatusConflict, expectedCode: "LABEL_ALREADY_EXISTS"},
		{name: "validation", err: ErrInvalidRequest, expectedStatus: http.StatusBadRequest, expectedCode: "VALIDATION_ERROR"},
		{name: "tenant required", err: ErrTenantRequired, expectedStatus: http.StatusBadRequest, expectedCode: "VALIDATION_ERROR"},
		{name: "project id required", err: ErrProjectIDRequired, expectedStatus: http.StatusBadRequest, expectedCode: "VALIDATION_ERROR"},
		{name: "schema mismatch", err: &pgconn.PgError{Code: "42703"}, expectedStatus: http.StatusServiceUnavailable, expectedCode: "SCHEMA_MIGRATION_REQUIRED"},
		{name: "unknown", err: errors.New("unknown"), expectedStatus: http.StatusInternalServerError, expectedCode: "PROJECT_SERVICE_ERROR"},
	}

	for _, testCase := range testCases {
		testCase := testCase
		t.Run(testCase.name, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			writeStoreError(recorder, testCase.err)

			if recorder.Code != testCase.expectedStatus {
				t.Fatalf("expected status %d, got %d", testCase.expectedStatus, recorder.Code)
			}

			var payload map[string]any
			if err := json.Unmarshal(recorder.Body.Bytes(), &payload); err != nil {
				t.Fatalf("expected json response, got error %v", err)
			}
			if payload["code"] != testCase.expectedCode {
				t.Fatalf("expected error code %q, got %#v", testCase.expectedCode, payload["code"])
			}
		})
	}
}
