package infrastructure

import (
	"context"

	"github.com/lucas/cloud-tenants/apps/project-service/internal/domain"
)

type ProjectRepository interface {
	Save(ctx context.Context, project domain.Project) error
	CountActiveByTenant(ctx context.Context, tenantID string) (int64, error)
	ListByTenant(ctx context.Context, tenantID string) ([]domain.Project, error)
}
