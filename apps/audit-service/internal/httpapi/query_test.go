package httpapi

import (
	"net/url"
	"testing"
	"time"
)

func TestParseListLogsInputRejectsInvalidPageSize(t *testing.T) {
	t.Parallel()

	_, err := parseListLogsInput(url.Values{
		"tenant_id": {"d93cd18c-f617-422a-a0f5-122cde4861d3"},
		"page_size": {"0"},
	})
	if err == nil || err.code != "VALIDATION_ERROR" {
		t.Fatalf("expected page_size validation error, got %#v", err)
	}
}

func TestParseListLogsInputRejectsInvalidDateRange(t *testing.T) {
	t.Parallel()

	_, err := parseListLogsInput(url.Values{
		"tenant_id": {"d93cd18c-f617-422a-a0f5-122cde4861d3"},
		"from":      {"2026-05-05T00:00:00Z"},
		"to":        {"2026-05-04T00:00:00Z"},
	})
	if err == nil || err.code != "INVALID_DATE_RANGE" {
		t.Fatalf("expected invalid date range error, got %#v", err)
	}
}

func TestParseListLogsInputAcceptsRFC3339WithMilliseconds(t *testing.T) {
	t.Parallel()

	input, err := parseListLogsInput(url.Values{
		"tenant_id": {"d93cd18c-f617-422a-a0f5-122cde4861d3"},
		"from":      {"2026-05-04T00:00:00.000Z"},
		"to":        {"2026-05-04T23:59:59.999Z"},
	})
	if err != nil {
		t.Fatalf("expected millisecond timestamps to be accepted, got %#v", err)
	}
	if input.Filters.From == nil || input.Filters.To == nil {
		t.Fatal("expected from/to filters to be parsed")
	}
}

func TestAuditCursorRejectsMismatchedFilters(t *testing.T) {
	t.Parallel()

	cursor, err := encodeAuditCursor(AuditLog{
		ID:        "bffec4ec-c65a-4ba9-b1f8-c8400a4d7987",
		CreatedAt: time.Date(2026, 5, 4, 3, 0, 0, 0, time.UTC),
	}, "action=PROJECT_CREATED")
	if err != nil {
		t.Fatalf("encode cursor: %v", err)
	}

	_, validationErr := decodeAuditCursor(cursor, "action=PROJECT_UPDATED")
	if validationErr == nil || validationErr.code != "INVALID_CURSOR" {
		t.Fatalf("expected invalid cursor error, got %#v", validationErr)
	}
}

func TestAuditCursorRoundTrip(t *testing.T) {
	t.Parallel()

	expectedTime := time.Date(2026, 5, 4, 3, 0, 0, 123456000, time.UTC)
	cursor, err := encodeAuditCursor(AuditLog{
		ID:        "bffec4ec-c65a-4ba9-b1f8-c8400a4d7987",
		CreatedAt: expectedTime,
	}, "filters=all")
	if err != nil {
		t.Fatalf("encode cursor: %v", err)
	}

	parsed, validationErr := decodeAuditCursor(cursor, "filters=all")
	if validationErr != nil {
		t.Fatalf("decode cursor: %#v", validationErr)
	}
	if parsed.ID != "bffec4ec-c65a-4ba9-b1f8-c8400a4d7987" {
		t.Fatalf("unexpected id %q", parsed.ID)
	}
	if !parsed.CreatedAt.Equal(expectedTime) {
		t.Fatalf("unexpected created_at %s", parsed.CreatedAt)
	}
}
