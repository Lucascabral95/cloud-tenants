package application

import (
	"errors"
	"strings"
	"time"

	"github.com/lucas/cloud-tenants/apps/audit-service/internal/domain"
)

var ErrInvalidAuditLog = errors.New("invalid audit log")

type Service struct{}

type AppendAuditLogCommand struct {
	ID            string
	TenantID      string
	ActorUserID   string
	Action        string
	EntityType    string
	EntityID      string
	MetadataJSON  string
	CorrelationID string
	TraceID       string
}

func NewService() *Service {
	return &Service{}
}

func (s *Service) NewAuditLog(command AppendAuditLogCommand) (domain.AuditLog, error) {
	action := strings.TrimSpace(command.Action)
	if command.ID == "" || command.TenantID == "" || action == "" {
		return domain.AuditLog{}, ErrInvalidAuditLog
	}

	return domain.AuditLog{
		ID:            command.ID,
		TenantID:      command.TenantID,
		ActorUserID:   command.ActorUserID,
		Action:        action,
		EntityType:    command.EntityType,
		EntityID:      command.EntityID,
		MetadataJSON:  command.MetadataJSON,
		CorrelationID: command.CorrelationID,
		TraceID:       command.TraceID,
		CreatedAt:     time.Now().UTC(),
	}, nil
}
