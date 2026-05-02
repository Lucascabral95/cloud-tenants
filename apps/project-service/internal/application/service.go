package application

import (
	"errors"
	"strings"
	"time"

	"github.com/lucas/cloud-tenants/apps/project-service/internal/domain"
)

var (
	ErrInvalidProject    = errors.New("invalid project")
	ErrPlanLimitExceeded = errors.New("plan limit exceeded")
)

type Service struct{}

type CreateProjectCommand struct {
	ID             string
	TenantID       string
	Name           string
	CreatedBy      string
	IdempotencyKey string
}

func NewService() *Service {
	return &Service{}
}

func (s *Service) NewProject(command CreateProjectCommand, currentProjectCount int64, projectLimit int64) (domain.Project, error) {
	name := strings.TrimSpace(command.Name)
	if command.ID == "" || command.TenantID == "" || command.CreatedBy == "" || command.IdempotencyKey == "" || name == "" {
		return domain.Project{}, ErrInvalidProject
	}
	if projectLimit >= 0 && currentProjectCount >= projectLimit {
		return domain.Project{}, ErrPlanLimitExceeded
	}

	now := time.Now().UTC()
	return domain.Project{
		ID:        command.ID,
		TenantID:  command.TenantID,
		Name:      name,
		Status:    domain.StatusActive,
		CreatedBy: command.CreatedBy,
		CreatedAt: now,
		UpdatedAt: now,
	}, nil
}

func (s *Service) Archive(project domain.Project) domain.Project {
	project.Status = domain.StatusArchived
	project.UpdatedAt = time.Now().UTC()
	return project
}
