package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
)

func TestReadInt(t *testing.T) {
	t.Run("uses fallback for empty value", func(t *testing.T) {
		if value := readInt("", 25, 100); value != 25 {
			t.Fatalf("expected fallback value, got %d", value)
		}
	})

	t.Run("uses fallback for invalid value", func(t *testing.T) {
		if value := readInt("not-a-number", 25, 100); value != 25 {
			t.Fatalf("expected fallback value, got %d", value)
		}
	})

	t.Run("uses fallback for non-positive value", func(t *testing.T) {
		if value := readInt("0", 25, 100); value != 25 {
			t.Fatalf("expected fallback value, got %d", value)
		}
	})

	t.Run("caps value at max", func(t *testing.T) {
		if value := readInt("200", 25, 100); value != 100 {
			t.Fatalf("expected max-capped value, got %d", value)
		}
	})

	t.Run("accepts valid bounded value", func(t *testing.T) {
		if value := readInt("40", 25, 100); value != 40 {
			t.Fatalf("expected parsed value 40, got %d", value)
		}
	})
}

func TestWriteStoreError(t *testing.T) {
	t.Run("maps monthly request limit to 429 with dedicated code", func(t *testing.T) {
		recorder := httptest.NewRecorder()
		writeStoreError(recorder, usageLimitExceededError{
			Metric:       "monthly_requests",
			CurrentUsage: 1000,
			Limit:        1000,
		})

		assertErrorResponse(t, recorder, http.StatusTooManyRequests, "MONTHLY_REQUEST_LIMIT_EXCEEDED")
	})

	t.Run("maps generic usage limit to 429", func(t *testing.T) {
		recorder := httptest.NewRecorder()
		writeStoreError(recorder, usageLimitExceededError{
			Metric:       "projects",
			CurrentUsage: 3,
			Limit:        3,
		})

		assertErrorResponse(t, recorder, http.StatusTooManyRequests, "USAGE_LIMIT_EXCEEDED")
	})

	t.Run("maps unknown plan to 400", func(t *testing.T) {
		recorder := httptest.NewRecorder()
		writeStoreError(recorder, ErrUnknownPlan)

		assertErrorResponse(t, recorder, http.StatusBadRequest, "UNKNOWN_PLAN")
	})

	t.Run("maps schema mismatch to 503", func(t *testing.T) {
		recorder := httptest.NewRecorder()
		writeStoreError(recorder, &pgconn.PgError{Code: "42P01"})

		assertErrorResponse(t, recorder, http.StatusServiceUnavailable, "SCHEMA_MIGRATION_REQUIRED")
	})

	t.Run("maps unknown errors to 500", func(t *testing.T) {
		recorder := httptest.NewRecorder()
		writeStoreError(recorder, &pgconn.PgError{Code: "XX000"})

		assertErrorResponse(t, recorder, http.StatusInternalServerError, "USAGE_SERVICE_ERROR")
	})
}

func assertErrorResponse(t *testing.T, recorder *httptest.ResponseRecorder, expectedStatus int, expectedCode string) {
	t.Helper()
	if recorder.Code != expectedStatus {
		t.Fatalf("expected status %d, got %d", expectedStatus, recorder.Code)
	}

	var payload map[string]any
	if err := json.Unmarshal(recorder.Body.Bytes(), &payload); err != nil {
		t.Fatalf("expected json response, got error %v", err)
	}
	if payload["code"] != expectedCode {
		t.Fatalf("expected code %q, got %#v", expectedCode, payload["code"])
	}
}
