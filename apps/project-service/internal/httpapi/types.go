package httpapi

import "time"

type Project struct {
	ID             string     `json:"id"`
	TenantID       string     `json:"tenant_id"`
	Name           string     `json:"name"`
	Description    string     `json:"description"`
	Status         string     `json:"status"`
	Priority       string     `json:"priority"`
	Health         string     `json:"health"`
	DueDate        string     `json:"due_date,omitempty"`
	OwnerUserID    string     `json:"owner_user_id,omitempty"`
	CreatedBy      string     `json:"created_by"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
	ArchivedAt     string     `json:"archived_at,omitempty"`
	CompletedAt    string     `json:"completed_at,omitempty"`
	Labels         []Label    `json:"labels"`
	OpenTasks      int64      `json:"open_tasks"`
	CompletedTasks int64      `json:"completed_tasks"`
	TaskCounts     TaskCounts `json:"task_counts"`
	LastActivityAt *time.Time `json:"last_activity_at,omitempty"`
}

type TaskCounts struct {
	Total int64 `json:"total"`
	Done  int64 `json:"done"`
}

type ProjectDetail struct {
	Project  Project           `json:"project"`
	Tasks    []ProjectTask     `json:"tasks"`
	Notes    []ProjectNote     `json:"notes"`
	Members  []ProjectMember   `json:"members"`
	Activity []ProjectActivity `json:"activity"`
}

type ProjectTask struct {
	ID             string    `json:"id"`
	TenantID       string    `json:"tenant_id"`
	ProjectID      string    `json:"project_id"`
	Title          string    `json:"title"`
	Status         string    `json:"status"`
	AssigneeUserID string    `json:"assignee_user_id,omitempty"`
	DueDate        string    `json:"due_date,omitempty"`
	Position       int       `json:"position"`
	CreatedBy      string    `json:"created_by"`
	CompletedAt    string    `json:"completed_at,omitempty"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

type ProjectNote struct {
	ID        string    `json:"id"`
	TenantID  string    `json:"tenant_id"`
	ProjectID string    `json:"project_id"`
	Body      string    `json:"body"`
	CreatedBy string    `json:"created_by"`
	CreatedAt time.Time `json:"created_at"`
}

type ProjectMember struct {
	ProjectID string    `json:"project_id"`
	TenantID  string    `json:"tenant_id"`
	UserID    string    `json:"user_id"`
	Role      string    `json:"role"`
	CreatedAt time.Time `json:"added_at"`
}

type ProjectActivity struct {
	ID          string    `json:"id"`
	TenantID    string    `json:"tenant_id"`
	ProjectID   string    `json:"project_id"`
	ActorUserID string    `json:"actor_user_id"`
	Action      string    `json:"action"`
	CreatedAt   time.Time `json:"occurred_at"`
}

type Label struct {
	ID        string    `json:"id"`
	TenantID  string    `json:"tenant_id"`
	Name      string    `json:"name"`
	Color     string    `json:"color"`
	CreatedAt time.Time `json:"created_at"`
}

type ListProjectsResponse struct {
	Items []Project    `json:"items"`
	Stats ProjectStats `json:"stats"`
}

type ProjectStats struct {
	Total          int64     `json:"total"`
	Active         int64     `json:"active"`
	Archived       int64     `json:"archived"`
	Completed      int64     `json:"completed"`
	AtRisk         int64     `json:"at_risk"`
	Blocked        int64     `json:"blocked"`
	Overdue        int64     `json:"overdue"`
	RecentProjects []Project `json:"recent_projects"`
}

type CreateProjectRequest struct {
	TenantID       string   `json:"tenant_id"`
	Name           string   `json:"name"`
	Description    string   `json:"description"`
	Priority       string   `json:"priority"`
	DueDate        string   `json:"due_date"`
	OwnerUserID    string   `json:"owner_user_id"`
	CreatedBy      string   `json:"created_by"`
	IdempotencyKey string   `json:"idempotency_key"`
	Labels         []string `json:"labels"`
}

type UpdateProjectRequest struct {
	TenantID    string   `json:"tenant_id"`
	ActorUserID string   `json:"actor_user_id"`
	Name        string   `json:"name"`
	Description *string  `json:"description"`
	Status      string   `json:"status"`
	Priority    string   `json:"priority"`
	Health      string   `json:"health"`
	DueDate     *string  `json:"due_date"`
	OwnerUserID *string  `json:"owner_user_id"`
	Labels      []string `json:"labels"`
}

type CreateTaskRequest struct {
	TenantID       string `json:"tenant_id"`
	ActorUserID    string `json:"actor_user_id"`
	Title          string `json:"title"`
	AssigneeUserID string `json:"assignee_user_id"`
	DueDate        string `json:"due_date"`
}

type UpdateTaskRequest struct {
	TenantID       string  `json:"tenant_id"`
	ActorUserID    string  `json:"actor_user_id"`
	Title          *string `json:"title"`
	Status         *string `json:"status"`
	AssigneeUserID *string `json:"assignee_user_id"`
	DueDate        *string `json:"due_date"`
	Position       *int    `json:"position"`
}

type CreateNoteRequest struct {
	TenantID    string `json:"tenant_id"`
	ActorUserID string `json:"actor_user_id"`
	Body        string `json:"body"`
}

type CreateLabelRequest struct {
	TenantID string `json:"tenant_id"`
	Name     string `json:"name"`
	Color    string `json:"color"`
}

type AssignMemberRequest struct {
	TenantID    string `json:"tenant_id"`
	ActorUserID string `json:"actor_user_id"`
	UserID      string `json:"user_id"`
	Role        string `json:"role"`
}
