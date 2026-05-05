package application

import (
	"testing"

	"github.com/lucas/cloud-tenants/apps/usage-service/internal/domain"
)

func TestValidateRejectsUnknownMetric(t *testing.T) {
	t.Parallel()

	service := NewService()
	_, err := service.Validate(domain.Metric("UNKNOWN"), 0, 1, domain.PlanLimits{
		PlanCode:        "FREE",
		MaxProjects:     3,
		MaxUsers:        3,
		MonthlyRequests: 1000,
	})
	if err != ErrUnknownMetric {
		t.Fatalf("expected ErrUnknownMetric, got %v", err)
	}
}

func TestValidateRejectsWhenQuotaWouldBeExceeded(t *testing.T) {
	t.Parallel()

	service := NewService()
	decision, err := service.Validate(domain.MetricMonthlyRequests, 999, 2, domain.PlanLimits{
		PlanCode:        "FREE",
		MaxProjects:     3,
		MaxUsers:        3,
		MonthlyRequests: 1000,
	})
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if decision.Allowed {
		t.Fatal("expected decision to deny request")
	}
	if decision.Reason != "PLAN_LIMIT_EXCEEDED" {
		t.Fatalf("unexpected reason %q", decision.Reason)
	}
}

func TestValidateAllowsWhenUnderLimitAndSupportsUnlimitedPlans(t *testing.T) {
	t.Parallel()

	service := NewService()
	allowed, err := service.Validate(domain.MetricProjects, 1, 1, domain.PlanLimits{
		PlanCode:        "PRO",
		MaxProjects:     10,
		MaxUsers:        20,
		MonthlyRequests: 10000,
	})
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if !allowed.Allowed {
		t.Fatal("expected decision to allow")
	}
	if allowed.Limit != 10 {
		t.Fatalf("unexpected project limit %d", allowed.Limit)
	}

	unlimited, err := service.Validate(domain.MetricUsers, 200, 100, domain.PlanLimits{
		PlanCode:        "ENTERPRISE",
		MaxProjects:     -1,
		MaxUsers:        -1,
		MonthlyRequests: -1,
	})
	if err != nil {
		t.Fatalf("expected no error for unlimited plan, got %v", err)
	}
	if !unlimited.Allowed {
		t.Fatal("expected unlimited decision to allow")
	}
	if unlimited.Limit != -1 {
		t.Fatalf("unexpected unlimited limit %d", unlimited.Limit)
	}
}
