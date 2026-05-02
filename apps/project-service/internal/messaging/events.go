package messaging

type ProjectCreatedEvent struct {
	EventID       string
	TenantID      string
	ProjectID     string
	CreatedBy     string
	CorrelationID string
}
