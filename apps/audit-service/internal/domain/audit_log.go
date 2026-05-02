package domain

import "time"

type AuditLog struct {
	ID            string
	TenantID      string
	ActorUserID   string
	Action        string
	EntityType    string
	EntityID      string
	MetadataJSON  string
	CorrelationID string
	TraceID       string
	CreatedAt     time.Time
}
