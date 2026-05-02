package domain

import "time"

type ProjectStatus string

const (
	StatusActive   ProjectStatus = "ACTIVE"
	StatusArchived ProjectStatus = "ARCHIVED"
)

type Project struct {
	ID        string
	TenantID  string
	Name      string
	Status    ProjectStatus
	CreatedBy string
	CreatedAt time.Time
	UpdatedAt time.Time
}
