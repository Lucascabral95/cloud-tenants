package application

import (
	"errors"
	"strings"

	"github.com/lucas/cloud-tenants/apps/tenant-service/internal/domain"
)

var ErrInvalidTenant = errors.New("invalid tenant")

type Service struct{}

type CreateTenantCommand struct {
	Name           string
	Slug           string
	IdempotencyKey string
}

func NewService() *Service {
	return &Service{}
}

func (s *Service) NewOnboardingTenant(id string, command CreateTenantCommand) (domain.Tenant, error) {
	name := strings.TrimSpace(command.Name)
	slug := strings.TrimSpace(command.Slug)
	if id == "" || name == "" || slug == "" || command.IdempotencyKey == "" {
		return domain.Tenant{}, ErrInvalidTenant
	}

	return domain.Tenant{
		ID:     id,
		Name:   name,
		Slug:   slug,
		Status: domain.StatusOnboarding,
	}, nil
}

func (s *Service) Activate(tenant domain.Tenant) (domain.Tenant, error) {
	if !tenant.CanActivate() {
		return domain.Tenant{}, ErrInvalidTenant
	}

	tenant.Status = domain.StatusActive
	return tenant, nil
}
