package domain

type TenantStatus string

const (
	StatusOnboarding       TenantStatus = "ONBOARDING"
	StatusActive           TenantStatus = "ACTIVE"
	StatusTrial            TenantStatus = "TRIAL"
	StatusSuspended        TenantStatus = "SUSPENDED"
	StatusCancelled        TenantStatus = "CANCELLED"
	StatusOnboardingFailed TenantStatus = "ONBOARDING_FAILED"
)

type Tenant struct {
	ID     string
	Name   string
	Slug   string
	Status TenantStatus
}

func (t Tenant) CanActivate() bool {
	return t.Status == StatusOnboarding || t.Status == StatusTrial
}
