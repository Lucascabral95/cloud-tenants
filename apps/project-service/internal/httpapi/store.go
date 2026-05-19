package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrNotFound          = errors.New("project not found")
	ErrInvalidRequest    = errors.New("invalid project request")
	ErrDuplicateProject  = errors.New("project already exists")
	ErrDuplicateLabel    = errors.New("project label already exists")
	ErrTenantRequired    = errors.New("tenant_id is required")
	ErrProjectIDRequired = errors.New("project_id is required")
)

type Store struct {
	pool *pgxpool.Pool
}

type PoolStats struct {
	AcquireCount      int64 `json:"acquire_count"`
	AcquiredConns     int32 `json:"acquired_connections"`
	IdleConns         int32 `json:"idle_connections"`
	TotalConns        int32 `json:"total_connections"`
	MaxConns          int32 `json:"max_connections"`
	EmptyAcquireCount int64 `json:"empty_acquire_count"`
}

type ListFilters struct {
	TenantID string
	Query    string
	Status   string
	Priority string
	Health   string
	OwnerID  string
	LabelID  string
	Sort     string
	PageSize int
}

func NewStore(pool *pgxpool.Pool) *Store {
	return &Store{pool: pool}
}

func (s *Store) Close() {
	s.pool.Close()
}

func (s *Store) Ping(ctx context.Context) error {
	return s.pool.Ping(ctx)
}

func (s *Store) PoolStats() PoolStats {
	stats := s.pool.Stat()
	return PoolStats{
		AcquireCount:      stats.AcquireCount(),
		AcquiredConns:     stats.AcquiredConns(),
		IdleConns:         stats.IdleConns(),
		TotalConns:        stats.TotalConns(),
		MaxConns:          stats.MaxConns(),
		EmptyAcquireCount: stats.EmptyAcquireCount(),
	}
}

func (s *Store) ListProjects(ctx context.Context, filters ListFilters) ([]Project, error) {
	if filters.TenantID == "" {
		return nil, ErrTenantRequired
	}
	if filters.PageSize <= 0 || filters.PageSize > 100 {
		filters.PageSize = 100
	}

	where := []string{"p.tenant_id = $1"}
	args := []any{filters.TenantID}
	addArg := func(value any) string {
		args = append(args, value)
		return "$" + itoa(len(args))
	}

	if filters.Query != "" {
		where = append(where, "p.name ILIKE "+addArg("%"+filters.Query+"%"))
	}
	if filters.Status != "" {
		where = append(where, "p.status = "+addArg(filters.Status))
	}
	if filters.Priority != "" {
		where = append(where, "p.priority = "+addArg(filters.Priority))
	}
	if filters.Health != "" {
		where = append(where, "p.health = "+addArg(filters.Health))
	}
	if filters.OwnerID != "" {
		where = append(where, "p.owner_user_id = "+addArg(filters.OwnerID))
	}
	if filters.LabelID != "" {
		where = append(where, `EXISTS (
			SELECT 1
			FROM project_label_assignments pla
			JOIN project_labels pl ON pl.id = pla.label_id AND pl.tenant_id = pla.tenant_id
			WHERE pla.project_id = p.id
			  AND pla.tenant_id = p.tenant_id
			  AND (pla.label_id::text = `+addArg(filters.LabelID)+` OR pl.name = `+addArg(filters.LabelID)+`)
		)`)
	}

	orderBy := "p.updated_at DESC"
	switch filters.Sort {
	case "created_at", "created_desc":
		orderBy = "p.created_at DESC"
	case "due_date", "due_asc":
		orderBy = "p.due_date ASC NULLS LAST, p.updated_at DESC"
	case "priority", "priority_desc":
		orderBy = "CASE p.priority WHEN 'URGENT' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END, p.updated_at DESC"
	case "name", "name_asc":
		orderBy = "p.name ASC"
	}

	args = append(args, filters.PageSize)
	sql := projectSelectSQL("WHERE "+strings.Join(where, " AND "), orderBy, "$"+itoa(len(args)))
	rows, err := s.pool.Query(ctx, sql, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	return scanProjects(rows)
}

func (s *Store) GetProject(ctx context.Context, tenantID, projectID string) (ProjectDetail, error) {
	if tenantID == "" {
		return ProjectDetail{}, ErrTenantRequired
	}
	if projectID == "" {
		return ProjectDetail{}, ErrProjectIDRequired
	}

	rows, err := s.pool.Query(ctx, projectSelectSQL("WHERE p.tenant_id = $1 AND p.id = $2", "p.updated_at DESC", "1"), tenantID, projectID)
	if err != nil {
		return ProjectDetail{}, err
	}
	projects, err := scanProjects(rows)
	if err != nil {
		return ProjectDetail{}, err
	}
	if len(projects) == 0 {
		return ProjectDetail{}, ErrNotFound
	}

	tasks, err := s.ListTasks(ctx, tenantID, projectID)
	if err != nil {
		return ProjectDetail{}, err
	}
	notes, err := s.ListNotes(ctx, tenantID, projectID)
	if err != nil {
		return ProjectDetail{}, err
	}
	members, err := s.ListMembers(ctx, tenantID, projectID)
	if err != nil {
		return ProjectDetail{}, err
	}
	activity, err := s.ListActivity(ctx, tenantID, projectID, 25)
	if err != nil {
		return ProjectDetail{}, err
	}

	return ProjectDetail{
		Project:  projects[0],
		Tasks:    tasks,
		Notes:    notes,
		Members:  members,
		Activity: activity,
	}, nil
}

func (s *Store) CreateProject(ctx context.Context, input CreateProjectRequest) (Project, error) {
	input.Name = strings.TrimSpace(input.Name)
	input.Priority = normalizeValue(input.Priority, "MEDIUM")
	if input.TenantID == "" || input.CreatedBy == "" || input.Name == "" {
		return Project{}, ErrInvalidRequest
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Project{}, err
	}
	defer rollback(ctx, tx)

	dueDate := nullableString(input.DueDate)
	ownerID := nullableString(input.OwnerUserID)
	row := tx.QueryRow(ctx, `
		INSERT INTO projects (
			id, tenant_id, name, description, status, priority, health, due_date,
			owner_user_id, created_by, last_activity_at, metadata
		)
		VALUES (gen_random_uuid(), $1, $2, $3, 'ACTIVE', $4, 'ON_TRACK', NULLIF($5, '')::date,
			NULLIF($6, '')::uuid, $7, now(), '{}'::jsonb)
		RETURNING id::text
	`, input.TenantID, input.Name, input.Description, input.Priority, dueDate, ownerID, input.CreatedBy)

	var projectID string
	if err := row.Scan(&projectID); err != nil {
		if strings.Contains(err.Error(), "duplicate key") {
			return Project{}, ErrDuplicateProject
		}
		return Project{}, err
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO project_members (project_id, tenant_id, user_id, role)
		VALUES ($1, $2, $3, 'OWNER')
		ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role
	`, projectID, input.TenantID, input.CreatedBy); err != nil {
		return Project{}, err
	}

	if len(input.Labels) > 0 {
		if err := s.replaceLabels(ctx, tx, input.TenantID, projectID, input.Labels); err != nil {
			return Project{}, err
		}
	}

	if err := appendActivity(ctx, tx, input.TenantID, projectID, input.CreatedBy, "PROJECT_CREATED"); err != nil {
		return Project{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return Project{}, err
	}

	detail, err := s.GetProject(ctx, input.TenantID, projectID)
	if err != nil {
		return Project{}, err
	}
	return detail.Project, nil
}

func (s *Store) UpdateProject(ctx context.Context, projectID string, input UpdateProjectRequest) (Project, error) {
	if input.TenantID == "" || projectID == "" || input.ActorUserID == "" {
		return Project{}, ErrInvalidRequest
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Project{}, err
	}
	defer rollback(ctx, tx)

	current, err := s.GetProject(ctx, input.TenantID, projectID)
	if err != nil {
		return Project{}, err
	}

	name := current.Project.Name
	if strings.TrimSpace(input.Name) != "" {
		name = strings.TrimSpace(input.Name)
	}
	description := current.Project.Description
	if input.Description != nil {
		description = strings.TrimSpace(*input.Description)
	}
	status := normalizeValue(input.Status, current.Project.Status)
	priority := normalizeValue(input.Priority, current.Project.Priority)
	health := normalizeValue(input.Health, current.Project.Health)
	dueDate := current.Project.DueDate
	if input.DueDate != nil {
		dueDate = strings.TrimSpace(*input.DueDate)
	}
	ownerID := current.Project.OwnerUserID
	if input.OwnerUserID != nil {
		ownerID = strings.TrimSpace(*input.OwnerUserID)
	}

	_, err = tx.Exec(ctx, `
		UPDATE projects
		SET name = $3,
		    description = $4,
		    status = $5,
		    priority = $6,
		    health = $7,
		    due_date = NULLIF($8, '')::date,
		    owner_user_id = NULLIF($9, '')::uuid,
		    completed_at = CASE WHEN $5 = 'COMPLETED' THEN COALESCE(completed_at, now()) ELSE NULL END,
		    last_activity_at = now(),
		    updated_at = now()
		WHERE tenant_id = $1
		  AND id = $2
	`, input.TenantID, projectID, name, description, status, priority, health, dueDate, ownerID)
	if err != nil {
		return Project{}, err
	}

	if input.Labels != nil {
		if err := s.replaceLabels(ctx, tx, input.TenantID, projectID, input.Labels); err != nil {
			return Project{}, err
		}
	}

	if err := appendActivity(ctx, tx, input.TenantID, projectID, input.ActorUserID, "PROJECT_UPDATED"); err != nil {
		return Project{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Project{}, err
	}

	detail, err := s.GetProject(ctx, input.TenantID, projectID)
	if err != nil {
		return Project{}, err
	}
	return detail.Project, nil
}

func (s *Store) ArchiveProject(ctx context.Context, tenantID, projectID, actorUserID string) (Project, error) {
	return s.setArchiveState(ctx, tenantID, projectID, actorUserID, true)
}

func (s *Store) RestoreProject(ctx context.Context, tenantID, projectID, actorUserID string) (Project, error) {
	return s.setArchiveState(ctx, tenantID, projectID, actorUserID, false)
}

func (s *Store) setArchiveState(ctx context.Context, tenantID, projectID, actorUserID string, archived bool) (Project, error) {
	if tenantID == "" || projectID == "" || actorUserID == "" {
		return Project{}, ErrInvalidRequest
	}
	status := "ACTIVE"
	archivedAtSQL := "NULL"
	action := "PROJECT_RESTORED"
	if archived {
		status = "ARCHIVED"
		archivedAtSQL = "now()"
		action = "PROJECT_ARCHIVED"
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Project{}, err
	}
	defer rollback(ctx, tx)

	commandTag, err := tx.Exec(ctx, `
		UPDATE projects
		SET status = $3,
		    archived_at = `+archivedAtSQL+`,
		    last_activity_at = now(),
		    updated_at = now()
		WHERE tenant_id = $1
		  AND id = $2
	`, tenantID, projectID, status)
	if err != nil {
		return Project{}, err
	}
	if commandTag.RowsAffected() == 0 {
		return Project{}, ErrNotFound
	}
	if err := appendActivity(ctx, tx, tenantID, projectID, actorUserID, action); err != nil {
		return Project{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Project{}, err
	}
	detail, err := s.GetProject(ctx, tenantID, projectID)
	if err != nil {
		return Project{}, err
	}
	return detail.Project, nil
}

func (s *Store) CreateTask(ctx context.Context, projectID string, input CreateTaskRequest) (ProjectTask, error) {
	title := strings.TrimSpace(input.Title)
	if input.TenantID == "" || projectID == "" || input.ActorUserID == "" || title == "" {
		return ProjectTask{}, ErrInvalidRequest
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return ProjectTask{}, err
	}
	defer rollback(ctx, tx)

	var task ProjectTask
	err = tx.QueryRow(ctx, `
		INSERT INTO project_tasks (tenant_id, project_id, title, assignee_user_id, due_date, created_by, position)
		VALUES ($1, $2, $3, NULLIF($4, '')::uuid, NULLIF($5, '')::date, $6,
			COALESCE((SELECT MAX(position) + 1 FROM project_tasks WHERE tenant_id = $1 AND project_id = $2), 1))
		RETURNING id::text, tenant_id::text, project_id::text, title, status,
		          COALESCE(assignee_user_id::text, ''), COALESCE(due_date::text, ''),
		          position, created_by::text, COALESCE(completed_at::text, ''), created_at, updated_at
	`, input.TenantID, projectID, title, input.AssigneeUserID, input.DueDate, input.ActorUserID).Scan(
		&task.ID, &task.TenantID, &task.ProjectID, &task.Title, &task.Status, &task.AssigneeUserID,
		&task.DueDate, &task.Position, &task.CreatedBy, &task.CompletedAt, &task.CreatedAt, &task.UpdatedAt,
	)
	if err != nil {
		return ProjectTask{}, err
	}
	if err := touchProject(ctx, tx, input.TenantID, projectID); err != nil {
		return ProjectTask{}, err
	}
	if err := appendActivity(ctx, tx, input.TenantID, projectID, input.ActorUserID, "PROJECT_TASK_CREATED"); err != nil {
		return ProjectTask{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return ProjectTask{}, err
	}
	return task, nil
}

func (s *Store) UpdateTask(ctx context.Context, projectID, taskID string, input UpdateTaskRequest) (ProjectTask, error) {
	if input.TenantID == "" || projectID == "" || taskID == "" || input.ActorUserID == "" {
		return ProjectTask{}, ErrInvalidRequest
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return ProjectTask{}, err
	}
	defer rollback(ctx, tx)

	var current ProjectTask
	err = tx.QueryRow(ctx, taskSelectSQL()+` WHERE tenant_id = $1 AND project_id = $2 AND id = $3`, input.TenantID, projectID, taskID).Scan(
		&current.ID, &current.TenantID, &current.ProjectID, &current.Title, &current.Status, &current.AssigneeUserID,
		&current.DueDate, &current.Position, &current.CreatedBy, &current.CompletedAt, &current.CreatedAt, &current.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ProjectTask{}, ErrNotFound
		}
		return ProjectTask{}, err
	}

	title := current.Title
	if input.Title != nil && strings.TrimSpace(*input.Title) != "" {
		title = strings.TrimSpace(*input.Title)
	}
	status := current.Status
	if input.Status != nil && *input.Status != "" {
		status = *input.Status
	}
	assignee := current.AssigneeUserID
	if input.AssigneeUserID != nil {
		assignee = strings.TrimSpace(*input.AssigneeUserID)
	}
	dueDate := current.DueDate
	if input.DueDate != nil {
		dueDate = strings.TrimSpace(*input.DueDate)
	}
	position := current.Position
	if input.Position != nil {
		position = *input.Position
	}

	var task ProjectTask
	err = tx.QueryRow(ctx, `
		UPDATE project_tasks
		SET title = $4,
		    status = $5,
		    assignee_user_id = NULLIF($6, '')::uuid,
		    due_date = NULLIF($7, '')::date,
		    position = $8,
		    completed_at = CASE WHEN $5 = 'DONE' THEN COALESCE(completed_at, now()) ELSE NULL END,
		    updated_at = now()
		WHERE tenant_id = $1
		  AND project_id = $2
		  AND id = $3
		RETURNING id::text, tenant_id::text, project_id::text, title, status,
		          COALESCE(assignee_user_id::text, ''), COALESCE(due_date::text, ''),
		          position, created_by::text, COALESCE(completed_at::text, ''), created_at, updated_at
	`, input.TenantID, projectID, taskID, title, status, assignee, dueDate, position).Scan(
		&task.ID, &task.TenantID, &task.ProjectID, &task.Title, &task.Status, &task.AssigneeUserID,
		&task.DueDate, &task.Position, &task.CreatedBy, &task.CompletedAt, &task.CreatedAt, &task.UpdatedAt,
	)
	if err != nil {
		return ProjectTask{}, err
	}
	if err := touchProject(ctx, tx, input.TenantID, projectID); err != nil {
		return ProjectTask{}, err
	}
	if err := appendActivity(ctx, tx, input.TenantID, projectID, input.ActorUserID, "PROJECT_TASK_UPDATED"); err != nil {
		return ProjectTask{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return ProjectTask{}, err
	}
	return task, nil
}

func (s *Store) CreateNote(ctx context.Context, projectID string, input CreateNoteRequest) (ProjectNote, error) {
	body := strings.TrimSpace(input.Body)
	if input.TenantID == "" || projectID == "" || input.ActorUserID == "" || body == "" {
		return ProjectNote{}, ErrInvalidRequest
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return ProjectNote{}, err
	}
	defer rollback(ctx, tx)

	var note ProjectNote
	err = tx.QueryRow(ctx, `
		INSERT INTO project_notes (tenant_id, project_id, body, created_by)
		VALUES ($1, $2, $3, $4)
		RETURNING id::text, tenant_id::text, project_id::text, body, created_by::text, created_at
	`, input.TenantID, projectID, body, input.ActorUserID).Scan(&note.ID, &note.TenantID, &note.ProjectID, &note.Body, &note.CreatedBy, &note.CreatedAt)
	if err != nil {
		return ProjectNote{}, err
	}
	if err := touchProject(ctx, tx, input.TenantID, projectID); err != nil {
		return ProjectNote{}, err
	}
	if err := appendActivity(ctx, tx, input.TenantID, projectID, input.ActorUserID, "PROJECT_NOTE_CREATED"); err != nil {
		return ProjectNote{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return ProjectNote{}, err
	}
	return note, nil
}

func (s *Store) CreateLabel(ctx context.Context, input CreateLabelRequest) (Label, error) {
	name := strings.TrimSpace(input.Name)
	color := strings.TrimSpace(input.Color)
	if input.TenantID == "" || name == "" || color == "" {
		return Label{}, ErrInvalidRequest
	}

	var label Label
	err := s.pool.QueryRow(ctx, `
		INSERT INTO project_labels (tenant_id, name, color)
		VALUES ($1, $2, $3)
		RETURNING id::text, tenant_id::text, name, color, created_at
	`, input.TenantID, name, color).Scan(&label.ID, &label.TenantID, &label.Name, &label.Color, &label.CreatedAt)
	if err != nil {
		if strings.Contains(err.Error(), "duplicate key") {
			return Label{}, ErrDuplicateLabel
		}
		return Label{}, err
	}
	return label, nil
}

func (s *Store) ListLabels(ctx context.Context, tenantID string) ([]Label, error) {
	if tenantID == "" {
		return nil, ErrTenantRequired
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id::text, tenant_id::text, name, color, created_at
		FROM project_labels
		WHERE tenant_id = $1
		ORDER BY name ASC
	`, tenantID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	labels := make([]Label, 0)
	for rows.Next() {
		var label Label
		if err := rows.Scan(&label.ID, &label.TenantID, &label.Name, &label.Color, &label.CreatedAt); err != nil {
			return nil, err
		}
		labels = append(labels, label)
	}
	return labels, rows.Err()
}

func (s *Store) AssignMember(ctx context.Context, projectID string, input AssignMemberRequest) (ProjectMember, error) {
	role := normalizeValue(input.Role, "MEMBER")
	if input.TenantID == "" || projectID == "" || input.ActorUserID == "" || input.UserID == "" {
		return ProjectMember{}, ErrInvalidRequest
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return ProjectMember{}, err
	}
	defer rollback(ctx, tx)

	var member ProjectMember
	err = tx.QueryRow(ctx, `
		INSERT INTO project_members (project_id, tenant_id, user_id, role)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role
		RETURNING project_id::text, tenant_id::text, user_id::text, role, created_at
	`, projectID, input.TenantID, input.UserID, role).Scan(&member.ProjectID, &member.TenantID, &member.UserID, &member.Role, &member.CreatedAt)
	if err != nil {
		return ProjectMember{}, err
	}
	if err := touchProject(ctx, tx, input.TenantID, projectID); err != nil {
		return ProjectMember{}, err
	}
	if err := appendActivity(ctx, tx, input.TenantID, projectID, input.ActorUserID, "PROJECT_MEMBER_ASSIGNED"); err != nil {
		return ProjectMember{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return ProjectMember{}, err
	}
	return member, nil
}

func (s *Store) ListTasks(ctx context.Context, tenantID, projectID string) ([]ProjectTask, error) {
	rows, err := s.pool.Query(ctx, taskSelectSQL()+` WHERE tenant_id = $1 AND project_id = $2 ORDER BY position ASC, created_at ASC`, tenantID, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	tasks := make([]ProjectTask, 0)
	for rows.Next() {
		var task ProjectTask
		if err := rows.Scan(&task.ID, &task.TenantID, &task.ProjectID, &task.Title, &task.Status, &task.AssigneeUserID, &task.DueDate, &task.Position, &task.CreatedBy, &task.CompletedAt, &task.CreatedAt, &task.UpdatedAt); err != nil {
			return nil, err
		}
		tasks = append(tasks, task)
	}
	return tasks, rows.Err()
}

func (s *Store) ListNotes(ctx context.Context, tenantID, projectID string) ([]ProjectNote, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id::text, tenant_id::text, project_id::text, body, created_by::text, created_at
		FROM project_notes
		WHERE tenant_id = $1
		  AND project_id = $2
		ORDER BY created_at DESC
	`, tenantID, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	notes := make([]ProjectNote, 0)
	for rows.Next() {
		var note ProjectNote
		if err := rows.Scan(&note.ID, &note.TenantID, &note.ProjectID, &note.Body, &note.CreatedBy, &note.CreatedAt); err != nil {
			return nil, err
		}
		notes = append(notes, note)
	}
	return notes, rows.Err()
}

func (s *Store) ListMembers(ctx context.Context, tenantID, projectID string) ([]ProjectMember, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT project_id::text, tenant_id::text, user_id::text, role, created_at
		FROM project_members
		WHERE tenant_id = $1
		  AND project_id = $2
		ORDER BY created_at ASC
	`, tenantID, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	members := make([]ProjectMember, 0)
	for rows.Next() {
		var member ProjectMember
		if err := rows.Scan(&member.ProjectID, &member.TenantID, &member.UserID, &member.Role, &member.CreatedAt); err != nil {
			return nil, err
		}
		members = append(members, member)
	}
	return members, rows.Err()
}

func (s *Store) ListActivity(ctx context.Context, tenantID, projectID string, limit int) ([]ProjectActivity, error) {
	if limit <= 0 || limit > 100 {
		limit = 25
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id::text, tenant_id::text, project_id::text, actor_user_id::text, action, created_at
		FROM project_activity
		WHERE tenant_id = $1
		  AND project_id = $2
		ORDER BY created_at DESC
		LIMIT $3
	`, tenantID, projectID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	activity := make([]ProjectActivity, 0)
	for rows.Next() {
		var item ProjectActivity
		if err := rows.Scan(&item.ID, &item.TenantID, &item.ProjectID, &item.ActorUserID, &item.Action, &item.CreatedAt); err != nil {
			return nil, err
		}
		activity = append(activity, item)
	}
	return activity, rows.Err()
}

func (s *Store) Stats(ctx context.Context, tenantID string) (ProjectStats, error) {
	if tenantID == "" {
		return ProjectStats{}, ErrTenantRequired
	}
	var stats ProjectStats
	err := s.pool.QueryRow(ctx, `
		SELECT
		  COUNT(*)::bigint,
		  COUNT(*) FILTER (WHERE status = 'ACTIVE')::bigint,
		  COUNT(*) FILTER (WHERE status = 'ARCHIVED')::bigint,
		  COUNT(*) FILTER (WHERE status = 'COMPLETED')::bigint,
		  COUNT(*) FILTER (WHERE health = 'AT_RISK')::bigint,
		  COUNT(*) FILTER (WHERE health = 'BLOCKED')::bigint,
		  COUNT(*) FILTER (WHERE due_date < CURRENT_DATE AND status NOT IN ('COMPLETED', 'ARCHIVED'))::bigint
		FROM projects
		WHERE tenant_id = $1
	`, tenantID).Scan(&stats.Total, &stats.Active, &stats.Archived, &stats.Completed, &stats.AtRisk, &stats.Blocked, &stats.Overdue)
	if err != nil {
		return ProjectStats{}, err
	}

	recent, err := s.ListProjects(ctx, ListFilters{TenantID: tenantID, Sort: "updated_at", PageSize: 5})
	if err != nil {
		return ProjectStats{}, err
	}
	stats.RecentProjects = recent
	return stats, nil
}

func (s *Store) replaceLabels(ctx context.Context, tx pgx.Tx, tenantID, projectID string, labels []string) error {
	if _, err := tx.Exec(ctx, "DELETE FROM project_label_assignments WHERE tenant_id = $1 AND project_id = $2", tenantID, projectID); err != nil {
		return err
	}
	for _, labelName := range labels {
		labelName = strings.TrimSpace(labelName)
		if labelName == "" {
			continue
		}
		labelID, err := upsertLabel(ctx, tx, tenantID, labelName)
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO project_label_assignments (tenant_id, project_id, label_id)
			VALUES ($1, $2, $3)
			ON CONFLICT (project_id, label_id) DO NOTHING
		`, tenantID, projectID, labelID); err != nil {
			return err
		}
	}
	return nil
}

func upsertLabel(ctx context.Context, tx pgx.Tx, tenantID, name string) (string, error) {
	var labelID string
	err := tx.QueryRow(ctx, `
		INSERT INTO project_labels (tenant_id, name, color)
		VALUES ($1, $2, '#f5a623')
		ON CONFLICT (tenant_id, name) DO UPDATE
		SET name = EXCLUDED.name
		RETURNING id::text
	`, tenantID, name).Scan(&labelID)
	return labelID, err
}

func projectSelectSQL(whereClause, orderBy, limitPlaceholder string) string {
	return `
		SELECT
		  p.id::text,
		  p.tenant_id::text,
		  p.name,
		  COALESCE(p.description, ''),
		  p.status,
		  p.priority,
		  p.health,
		  COALESCE(p.due_date::text, ''),
		  COALESCE(p.owner_user_id::text, ''),
		  p.created_by::text,
		  p.created_at,
		  p.updated_at,
		  COALESCE(p.archived_at::text, ''),
		  COALESCE(p.completed_at::text, ''),
		  COALESCE(p.last_activity_at, p.updated_at),
		  COALESCE((
		    SELECT jsonb_agg(jsonb_build_object(
		      'id', pl.id,
		      'tenant_id', pl.tenant_id,
		      'name', pl.name,
		      'color', pl.color,
		      'created_at', pl.created_at
		    ) ORDER BY pl.name)
		    FROM project_label_assignments pla
		    JOIN project_labels pl ON pl.id = pla.label_id AND pl.tenant_id = p.tenant_id
		    WHERE pla.project_id = p.id
		  ), '[]'::jsonb)::text,
		  (SELECT COUNT(*) FROM project_tasks pt WHERE pt.tenant_id = p.tenant_id AND pt.project_id = p.id AND pt.status = 'TODO')::bigint,
		  (SELECT COUNT(*) FROM project_tasks pt WHERE pt.tenant_id = p.tenant_id AND pt.project_id = p.id AND pt.status = 'DONE')::bigint
		FROM projects p
		` + whereClause + `
		ORDER BY ` + orderBy + `
		LIMIT ` + limitPlaceholder
}

func scanProjects(rows pgx.Rows) ([]Project, error) {
	defer rows.Close()
	projects := make([]Project, 0)
	for rows.Next() {
		var project Project
		var labelsJSON string
		var lastActivity time.Time
		if err := rows.Scan(
			&project.ID,
			&project.TenantID,
			&project.Name,
			&project.Description,
			&project.Status,
			&project.Priority,
			&project.Health,
			&project.DueDate,
			&project.OwnerUserID,
			&project.CreatedBy,
			&project.CreatedAt,
			&project.UpdatedAt,
			&project.ArchivedAt,
			&project.CompletedAt,
			&lastActivity,
			&labelsJSON,
			&project.OpenTasks,
			&project.CompletedTasks,
		); err != nil {
			return nil, err
		}
		project.LastActivityAt = &lastActivity
		project.TaskCounts = TaskCounts{
			Total: project.OpenTasks + project.CompletedTasks,
			Done:  project.CompletedTasks,
		}
		if err := json.Unmarshal([]byte(labelsJSON), &project.Labels); err != nil {
			return nil, err
		}
		projects = append(projects, project)
	}
	return projects, rows.Err()
}

func taskSelectSQL() string {
	return `
		SELECT id::text, tenant_id::text, project_id::text, title, status,
		       COALESCE(assignee_user_id::text, ''), COALESCE(due_date::text, ''),
		       position, created_by::text, COALESCE(completed_at::text, ''), created_at, updated_at
		FROM project_tasks
	`
}

func appendActivity(ctx context.Context, tx pgx.Tx, tenantID, projectID, actorUserID, action string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO project_activity (id, tenant_id, project_id, actor_user_id, action)
		VALUES (gen_random_uuid(), $1, $2, $3, $4)
	`, tenantID, projectID, actorUserID, action)
	return err
}

func touchProject(ctx context.Context, tx pgx.Tx, tenantID, projectID string) error {
	_, err := tx.Exec(ctx, "UPDATE projects SET last_activity_at = now(), updated_at = now() WHERE tenant_id = $1 AND id = $2", tenantID, projectID)
	return err
}

func rollback(ctx context.Context, tx pgx.Tx) {
	_ = tx.Rollback(ctx)
}

func normalizeValue(value, fallback string) string {
	value = strings.TrimSpace(strings.ToUpper(value))
	if value == "" {
		return fallback
	}
	return value
}

func nullableString(value string) string {
	return strings.TrimSpace(value)
}

func itoa(value int) string {
	if value == 0 {
		return "0"
	}
	digits := make([]byte, 0, 10)
	for value > 0 {
		digits = append([]byte{byte('0' + value%10)}, digits...)
		value /= 10
	}
	return string(digits)
}
