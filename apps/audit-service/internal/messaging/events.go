package messaging

type ConsumedEvent struct {
	EventID       string
	EventType     string
	TenantID      string
	CorrelationID string
	PayloadJSON   string
}
