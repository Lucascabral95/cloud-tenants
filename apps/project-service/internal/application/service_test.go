package application

import (
	"testing"
	"time"

	"github.com/lucas/cloud-tenants/apps/project-service/internal/domain"
)

func TestNewProjectRejectsInvalidInput(t *testing.T) {
	t.Parallel()

	service := NewService()
	_, err := service.NewProject(CreateProjectCommand{
		ID:             "",
		TenantID:       "tenant-1",
		Name:           "Roadmap",
		CreatedBy:      "user-1",
		IdempotencyKey: "project-001",
	}, 0, 10)
	if err != ErrInvalidProject {
		t.Fatalf("expected ErrInvalidProject, got %v", err)
	}
}

func TestNewProjectEnforcesPlanLimit(t *testing.T) {
	t.Parallel()

	service := NewService()
	_, err := service.NewProject(CreateProjectCommand{
		ID:             "project-1",
		TenantID:       "tenant-1",
		Name:           "Roadmap",
		CreatedBy:      "user-1",
		IdempotencyKey: "project-002",
	}, 3, 3)
	if err != ErrPlanLimitExceeded {
		t.Fatalf("expected ErrPlanLimitExceeded, got %v", err)
	}
}

func TestNewProjectBuildsActiveProject(t *testing.T) {
	t.Parallel()

	service := NewService()
	project, err := service.NewProject(CreateProjectCommand{
		ID:             "project-1",
		TenantID:       "tenant-1",
		Name:           "  Roadmap  ",
		CreatedBy:      "user-1",
		IdempotencyKey: "project-003",
	}, 2, 10)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if project.Name != "Roadmap" {
		t.Fatalf("unexpected project name %q", project.Name)
	}
	if project.Status != domain.StatusActive {
		t.Fatalf("unexpected project status %q", project.Status)
	}
	if project.CreatedAt.IsZero() || project.UpdatedAt.IsZero() {
		t.Fatal("expected timestamps to be initialized")
	}
}

func TestArchiveAlwaysSetsArchivedStatusAndRefreshesUpdatedAt(t *testing.T) {
	t.Parallel()

	service := NewService()
	initialTime := time.Now().UTC().Add(-2 * time.Hour)
	archived := service.Archive(domain.Project{
		ID:        "project-1",
		TenantID:  "tenant-1",
		Name:      "Roadmap",
		Status:    domain.StatusActive,
		CreatedBy: "user-1",
		CreatedAt: initialTime,
		UpdatedAt: initialTime,
	})
	if archived.Status != domain.StatusArchived {
		t.Fatalf("expected archived status, got %q", archived.Status)
	}
	if !archived.UpdatedAt.After(initialTime) {
		t.Fatal("expected UpdatedAt to be refreshed")
	}
}
