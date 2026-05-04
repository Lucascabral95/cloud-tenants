package httpapi

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const (
	defaultAuditPageSize = 25
	maxAuditPageSize     = 100
	maxFacetValues       = 100
	facetLookbackDays    = 90
)

var uuidPattern = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)

type queryValidationError struct {
	status  int
	code    string
	message string
}

type AuditLogFilters struct {
	Action          string
	EntityType      string
	EntityID        string
	ActorUserID     string
	CorrelationID   string
	TraceID         string
	IngestionSource string
	From            *time.Time
	To              *time.Time
}

type ListLogsInput struct {
	TenantID string
	PageSize int
	Filters  AuditLogFilters
	Cursor   *auditCursor
}

type ListLogsResult struct {
	Items   []AuditLog      `json:"items"`
	Page    auditPage       `json:"page"`
	Filters auditFilterEcho `json:"filters"`
}

type ListFacetsInput struct {
	TenantID string
	From     *time.Time
	To       *time.Time
}

type auditCursor struct {
	CreatedAt        time.Time
	ID               string
	FiltersSignature string
}

type auditCursorToken struct {
	Version          int    `json:"v"`
	CreatedAt        string `json:"created_at"`
	ID               string `json:"id"`
	FiltersSignature string `json:"filters_signature"`
}

type auditPage struct {
	PageSize   int    `json:"page_size"`
	NextCursor string `json:"next_cursor,omitempty"`
	HasMore    bool   `json:"has_more"`
}

type auditFilterEcho struct {
	Action          string `json:"action,omitempty"`
	EntityType      string `json:"entity_type,omitempty"`
	EntityID        string `json:"entity_id,omitempty"`
	ActorUserID     string `json:"actor_user_id,omitempty"`
	CorrelationID   string `json:"correlation_id,omitempty"`
	TraceID         string `json:"trace_id,omitempty"`
	IngestionSource string `json:"ingestion_source,omitempty"`
	From            string `json:"from,omitempty"`
	To              string `json:"to,omitempty"`
}

type auditFacetsResponse struct {
	Actions          []string `json:"actions"`
	EntityTypes      []string `json:"entity_types"`
	IngestionSources []string `json:"ingestion_sources"`
}

func parseListLogsInput(values url.Values) (ListLogsInput, *queryValidationError) {
	if err := validateAllowedKeys(values, map[string]struct{}{
		"tenant_id":        {},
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
	}); err != nil {
		return ListLogsInput{}, err
	}

	tenantID := strings.TrimSpace(values.Get("tenant_id"))
	if !isUUID(tenantID) {
		return ListLogsInput{}, validationError("tenant_id must be a valid UUID.")
	}

	pageSize, err := parsePageSize(values.Get("page_size"))
	if err != nil {
		return ListLogsInput{}, err
	}

	filters, validationErr := parseAuditFilters(values)
	if validationErr != nil {
		return ListLogsInput{}, validationErr
	}

	var cursor *auditCursor
	if rawCursor := strings.TrimSpace(values.Get("cursor")); rawCursor != "" {
		parsedCursor, cursorErr := decodeAuditCursor(rawCursor, filters.signature())
		if cursorErr != nil {
			return ListLogsInput{}, cursorErr
		}
		cursor = parsedCursor
	}

	return ListLogsInput{
		TenantID: tenantID,
		PageSize: pageSize,
		Filters:  filters,
		Cursor:   cursor,
	}, nil
}

func parseListFacetsInput(values url.Values) (ListFacetsInput, *queryValidationError) {
	if err := validateAllowedKeys(values, map[string]struct{}{
		"tenant_id": {},
		"from":      {},
		"to":        {},
	}); err != nil {
		return ListFacetsInput{}, err
	}

	tenantID := strings.TrimSpace(values.Get("tenant_id"))
	if !isUUID(tenantID) {
		return ListFacetsInput{}, validationError("tenant_id must be a valid UUID.")
	}

	from, to, err := parseDateRange(values.Get("from"), values.Get("to"))
	if err != nil {
		return ListFacetsInput{}, err
	}

	return ListFacetsInput{
		TenantID: tenantID,
		From:     from,
		To:       to,
	}, nil
}

func parseAuditFilters(values url.Values) (AuditLogFilters, *queryValidationError) {
	from, to, err := parseDateRange(values.Get("from"), values.Get("to"))
	if err != nil {
		return AuditLogFilters{}, err
	}

	filters := AuditLogFilters{
		Action:          strings.TrimSpace(values.Get("action")),
		EntityType:      strings.TrimSpace(values.Get("entity_type")),
		EntityID:        strings.TrimSpace(values.Get("entity_id")),
		ActorUserID:     strings.TrimSpace(values.Get("actor_user_id")),
		CorrelationID:   strings.TrimSpace(values.Get("correlation_id")),
		TraceID:         strings.TrimSpace(values.Get("trace_id")),
		IngestionSource: strings.TrimSpace(values.Get("ingestion_source")),
		From:            from,
		To:              to,
	}

	if filters.ActorUserID != "" && !isUUID(filters.ActorUserID) {
		return AuditLogFilters{}, validationError("actor_user_id must be a valid UUID.")
	}

	return filters, nil
}

func parsePageSize(raw string) (int, *queryValidationError) {
	if strings.TrimSpace(raw) == "" {
		return defaultAuditPageSize, nil
	}

	pageSize, err := strconv.Atoi(raw)
	if err != nil {
		return 0, validationError("page_size must be an integer between 1 and 100.")
	}
	if pageSize < 1 || pageSize > maxAuditPageSize {
		return 0, validationError("page_size must be between 1 and 100.")
	}

	return pageSize, nil
}

func parseDateRange(rawFrom string, rawTo string) (*time.Time, *time.Time, *queryValidationError) {
	from, err := parseRFC3339Time(rawFrom)
	if err != nil {
		return nil, nil, validationError("from must be a valid RFC3339 UTC timestamp.")
	}

	to, err := parseRFC3339Time(rawTo)
	if err != nil {
		return nil, nil, validationError("to must be a valid RFC3339 UTC timestamp.")
	}

	if from != nil && to != nil && from.After(*to) {
		return nil, nil, &queryValidationError{
			status:  400,
			code:    "INVALID_DATE_RANGE",
			message: "from must be earlier than or equal to to.",
		}
	}

	return from, to, nil
}

func parseRFC3339Time(raw string) (*time.Time, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil, nil
	}

	parsed, err := time.Parse(time.RFC3339Nano, trimmed)
	if err != nil {
		return nil, err
	}

	utc := parsed.UTC()
	return &utc, nil
}

func validateAllowedKeys(values url.Values, allowed map[string]struct{}) *queryValidationError {
	for key := range values {
		if _, ok := allowed[key]; !ok {
			return validationError(fmt.Sprintf("%s is not a supported query parameter.", key))
		}
	}

	return nil
}

func validationError(message string) *queryValidationError {
	return &queryValidationError{
		status:  400,
		code:    "VALIDATION_ERROR",
		message: message,
	}
}

func invalidCursorError(message string) *queryValidationError {
	return &queryValidationError{
		status:  400,
		code:    "INVALID_CURSOR",
		message: message,
	}
}

func (f AuditLogFilters) signature() string {
	parts := []string{
		"action=" + f.Action,
		"entity_type=" + f.EntityType,
		"entity_id=" + f.EntityID,
		"actor_user_id=" + f.ActorUserID,
		"correlation_id=" + f.CorrelationID,
		"trace_id=" + f.TraceID,
		"ingestion_source=" + f.IngestionSource,
		"from=" + formatTimePointer(f.From),
		"to=" + formatTimePointer(f.To),
	}

	return strings.Join(parts, "|")
}

func (f AuditLogFilters) echo() auditFilterEcho {
	return auditFilterEcho{
		Action:          f.Action,
		EntityType:      f.EntityType,
		EntityID:        f.EntityID,
		ActorUserID:     f.ActorUserID,
		CorrelationID:   f.CorrelationID,
		TraceID:         f.TraceID,
		IngestionSource: f.IngestionSource,
		From:            formatTimePointer(f.From),
		To:              formatTimePointer(f.To),
	}
}

func encodeAuditCursor(log AuditLog, filtersSignature string) (string, error) {
	token := auditCursorToken{
		Version:          1,
		CreatedAt:        log.CreatedAt.UTC().Format(time.RFC3339Nano),
		ID:               log.ID,
		FiltersSignature: filtersSignature,
	}

	payload, err := json.Marshal(token)
	if err != nil {
		return "", err
	}

	return base64.RawURLEncoding.EncodeToString(payload), nil
}

func decodeAuditCursor(raw string, filtersSignature string) (*auditCursor, *queryValidationError) {
	payload, err := base64.RawURLEncoding.DecodeString(raw)
	if err != nil {
		return nil, invalidCursorError("cursor is not valid.")
	}

	var token auditCursorToken
	if err := json.Unmarshal(payload, &token); err != nil {
		return nil, invalidCursorError("cursor is not valid.")
	}
	if token.Version != 1 {
		return nil, invalidCursorError("cursor version is not supported.")
	}
	if !isUUID(token.ID) {
		return nil, invalidCursorError("cursor id is not valid.")
	}
	createdAt, err := time.Parse(time.RFC3339Nano, token.CreatedAt)
	if err != nil {
		return nil, invalidCursorError("cursor timestamp is not valid.")
	}
	if token.FiltersSignature != filtersSignature {
		return nil, invalidCursorError("cursor does not match the current filters.")
	}

	return &auditCursor{
		CreatedAt:        createdAt.UTC(),
		ID:               token.ID,
		FiltersSignature: token.FiltersSignature,
	}, nil
}

func facetLookbackStart(now time.Time) time.Time {
	return now.UTC().AddDate(0, 0, -facetLookbackDays)
}

func formatTimePointer(value *time.Time) string {
	if value == nil {
		return ""
	}

	return value.UTC().Format(time.RFC3339)
}

func isUUID(value string) bool {
	return uuidPattern.MatchString(strings.TrimSpace(value))
}
