package messaging

type PlanChangedEvent struct {
	EventID       string
	TenantID      string
	CorrelationID string
	OldPlan       string
	NewPlan       string
}

type UsageLimitExceededEvent struct {
	EventID       string
	TenantID      string
	CorrelationID string
	LimitType     string
	CurrentUsage  int64
	Limit         int64
	Plan          string
}
