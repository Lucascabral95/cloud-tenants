package infrastructure

import (
	"context"

	"github.com/lucas/cloud-tenants/apps/tenant-service/internal/domain"
)

type TenantRepository interface {
	Save(ctx context.Context, tenant domain.Tenant) error
	FindByID(ctx context.Context, tenantID string) (domain.Tenant, error)
}
