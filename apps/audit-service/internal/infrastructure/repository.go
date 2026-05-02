package infrastructure

import (
	"context"

	"github.com/lucas/cloud-tenants/apps/audit-service/internal/domain"
)

type AuditLogRepository interface {
	Append(ctx context.Context, auditLog domain.AuditLog) error
	ListByTenant(ctx context.Context, tenantID string, limit int) ([]domain.AuditLog, error)
}
