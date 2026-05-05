package application

import (
	"testing"

	"github.com/lucas/cloud-tenants/apps/tenant-service/internal/domain"
)

func TestNewOnboardingTenantRequiresMandatoryFields(t *testing.T) {
	t.Parallel()

	service := NewService()
	_, err := service.NewOnboardingTenant("", CreateTenantCommand{
		Name:           "Acme",
		Slug:           "acme",
		IdempotencyKey: "tenant-001",
	})
	if err != ErrInvalidTenant {
		t.Fatalf("expected ErrInvalidTenant, got %v", err)
	}
}

func TestNewOnboardingTenantTrimsAndBuildsDomainEntity(t *testing.T) {
	t.Parallel()

	service := NewService()
	tenant, err := service.NewOnboardingTenant("tenant-1", CreateTenantCommand{
		Name:           "  Acme  ",
		Slug:           "  acme  ",
		IdempotencyKey: "tenant-002",
	})
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if tenant.ID != "tenant-1" {
		t.Fatalf("unexpected tenant id %q", tenant.ID)
	}
	if tenant.Name != "Acme" {
		t.Fatalf("unexpected tenant name %q", tenant.Name)
	}
	if tenant.Slug != "acme" {
		t.Fatalf("unexpected tenant slug %q", tenant.Slug)
	}
	if tenant.Status != domain.StatusOnboarding {
		t.Fatalf("unexpected tenant status %q", tenant.Status)
	}
}

func TestActivateOnlyAllowsOnboardingOrTrialStatuses(t *testing.T) {
	t.Parallel()

	service := NewService()
	_, err := service.Activate(domain.Tenant{
		ID:     "tenant-1",
		Name:   "Acme",
		Slug:   "acme",
		Status: domain.StatusSuspended,
	})
	if err != ErrInvalidTenant {
		t.Fatalf("expected ErrInvalidTenant, got %v", err)
	}

	activated, err := service.Activate(domain.Tenant{
		ID:     "tenant-2",
		Name:   "Beta",
		Slug:   "beta",
		Status: domain.StatusOnboarding,
	})
	if err != nil {
		t.Fatalf("expected onboarding tenant to be activatable, got %v", err)
	}
	if activated.Status != domain.StatusActive {
		t.Fatalf("expected ACTIVE status, got %q", activated.Status)
	}
}
