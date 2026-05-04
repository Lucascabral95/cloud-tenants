package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5/pgconn"
)

type Server struct {
	store *Store
}

func NewServer(store *Store) *Server {
	return &Server{store: store}
}

func (s *Server) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /internal/projects", s.handleListProjects)
	mux.HandleFunc("POST /internal/projects", s.handleCreateProject)
	mux.HandleFunc("GET /internal/projects/stats", s.handleProjectStats)
	mux.HandleFunc("GET /internal/projects/labels", s.handleListLabels)
	mux.HandleFunc("POST /internal/projects/labels", s.handleCreateLabel)
	mux.HandleFunc("/internal/projects/", s.handleProjectSubroutes)
}

func (s *Server) handleListProjects(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()
	search := firstNonEmpty(query.Get("search"), query.Get("q"))
	ownerID := firstNonEmpty(query.Get("owner"), query.Get("owner_user_id"))
	label := firstNonEmpty(query.Get("label"), query.Get("label_id"))
	projects, err := s.store.ListProjects(r.Context(), ListFilters{
		TenantID: query.Get("tenant_id"),
		Query:    search,
		Status:   query.Get("status"),
		Priority: query.Get("priority"),
		Health:   query.Get("health"),
		OwnerID:  ownerID,
		LabelID:  label,
		Sort:     query.Get("sort"),
		PageSize: readInt(query.Get("page_size"), 100),
	})
	if err != nil {
		writeStoreError(w, err)
		return
	}
	stats, err := s.store.Stats(r.Context(), query.Get("tenant_id"))
	if err != nil {
		writeStoreError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, ListProjectsResponse{Items: projects, Stats: stats})
}

func (s *Server) handleCreateProject(w http.ResponseWriter, r *http.Request) {
	var input CreateProjectRequest
	if !decodeJSON(w, r, &input) {
		return
	}
	project, err := s.store.CreateProject(r.Context(), input)
	if err != nil {
		writeStoreError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, project)
}

func (s *Server) handleProjectStats(w http.ResponseWriter, r *http.Request) {
	stats, err := s.store.Stats(r.Context(), r.URL.Query().Get("tenant_id"))
	if err != nil {
		writeStoreError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, stats)
}

func (s *Server) handleListLabels(w http.ResponseWriter, r *http.Request) {
	labels, err := s.store.ListLabels(r.Context(), r.URL.Query().Get("tenant_id"))
	if err != nil {
		writeStoreError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": labels})
}

func (s *Server) handleCreateLabel(w http.ResponseWriter, r *http.Request) {
	var input CreateLabelRequest
	if !decodeJSON(w, r, &input) {
		return
	}
	label, err := s.store.CreateLabel(r.Context(), input)
	if err != nil {
		writeStoreError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, label)
}

func (s *Server) handleProjectSubroutes(w http.ResponseWriter, r *http.Request) {
	parts := splitPath(strings.TrimPrefix(r.URL.Path, "/internal/projects/"))
	if len(parts) == 0 {
		writeError(w, http.StatusNotFound, "NOT_FOUND", "Project route was not found.")
		return
	}

	projectID := parts[0]
	if len(parts) == 1 {
		switch r.Method {
		case http.MethodGet:
			detail, err := s.store.GetProject(r.Context(), r.URL.Query().Get("tenant_id"), projectID)
			if err != nil {
				writeStoreError(w, err)
				return
			}
			writeJSON(w, http.StatusOK, detail)
		case http.MethodPatch:
			var input UpdateProjectRequest
			if !decodeJSON(w, r, &input) {
				return
			}
			project, err := s.store.UpdateProject(r.Context(), projectID, input)
			if err != nil {
				writeStoreError(w, err)
				return
			}
			writeJSON(w, http.StatusOK, project)
		default:
			writeError(w, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method is not allowed.")
		}
		return
	}

	switch parts[1] {
	case "archive":
		if r.Method != http.MethodPost {
			writeError(w, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method is not allowed.")
			return
		}
		tenantID, actorUserID := readTenantActor(r)
		project, err := s.store.ArchiveProject(r.Context(), tenantID, projectID, actorUserID)
		if err != nil {
			writeStoreError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, project)
	case "restore":
		if r.Method != http.MethodPost {
			writeError(w, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method is not allowed.")
			return
		}
		tenantID, actorUserID := readTenantActor(r)
		project, err := s.store.RestoreProject(r.Context(), tenantID, projectID, actorUserID)
		if err != nil {
			writeStoreError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, project)
	case "tasks":
		s.handleTaskSubroutes(w, r, projectID, parts)
	case "notes":
		if r.Method != http.MethodPost {
			writeError(w, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method is not allowed.")
			return
		}
		var input CreateNoteRequest
		if !decodeJSON(w, r, &input) {
			return
		}
		note, err := s.store.CreateNote(r.Context(), projectID, input)
		if err != nil {
			writeStoreError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, note)
	case "members":
		if r.Method != http.MethodPost {
			writeError(w, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method is not allowed.")
			return
		}
		var input AssignMemberRequest
		if !decodeJSON(w, r, &input) {
			return
		}
		member, err := s.store.AssignMember(r.Context(), projectID, input)
		if err != nil {
			writeStoreError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, member)
	default:
		writeError(w, http.StatusNotFound, "NOT_FOUND", "Project route was not found.")
	}
}

func (s *Server) handleTaskSubroutes(w http.ResponseWriter, r *http.Request, projectID string, parts []string) {
	if len(parts) == 2 {
		if r.Method != http.MethodPost {
			writeError(w, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method is not allowed.")
			return
		}
		var input CreateTaskRequest
		if !decodeJSON(w, r, &input) {
			return
		}
		task, err := s.store.CreateTask(r.Context(), projectID, input)
		if err != nil {
			writeStoreError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, task)
		return
	}

	if len(parts) == 3 && r.Method == http.MethodPatch {
		var input UpdateTaskRequest
		if !decodeJSON(w, r, &input) {
			return
		}
		task, err := s.store.UpdateTask(r.Context(), projectID, parts[2], input)
		if err != nil {
			writeStoreError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, task)
		return
	}

	writeError(w, http.StatusNotFound, "NOT_FOUND", "Task route was not found.")
}

func decodeJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	defer r.Body.Close()
	if err := json.NewDecoder(r.Body).Decode(target); err != nil {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Request body is invalid.")
		return false
	}
	return true
}

func writeStoreError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		writeError(w, http.StatusNotFound, "NOT_FOUND", "Project resource was not found.")
	case errors.Is(err, ErrDuplicateProject):
		writeError(w, http.StatusConflict, "PROJECT_ALREADY_EXISTS", "A project with this name already exists.")
	case errors.Is(err, ErrDuplicateLabel):
		writeError(w, http.StatusConflict, "LABEL_ALREADY_EXISTS", "A label with this name already exists.")
	case isSchemaMismatchError(err):
		writeError(w, http.StatusServiceUnavailable, "SCHEMA_MIGRATION_REQUIRED", "Project service schema is behind the running code. Run make db-migrate-project and recreate the API services.")
	case errors.Is(err, ErrInvalidRequest), errors.Is(err, ErrTenantRequired), errors.Is(err, ErrProjectIDRequired):
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
	default:
		writeError(w, http.StatusInternalServerError, "PROJECT_SERVICE_ERROR", "Project service failed.")
	}
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]string{
		"code":           code,
		"message":        message,
		"correlation_id": "project-service",
	})
}

func readTenantActor(r *http.Request) (string, string) {
	query := r.URL.Query()
	return query.Get("tenant_id"), query.Get("actor_user_id")
}

func splitPath(path string) []string {
	parts := strings.Split(strings.Trim(path, "/"), "/")
	if len(parts) == 1 && parts[0] == "" {
		return nil
	}
	return parts
}

func readInt(value string, fallback int) int {
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return fallback
	}
	return parsed
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if value != "" {
			return value
		}
	}
	return ""
}

func isSchemaMismatchError(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return false
	}

	return pgErr.Code == "42P01" || pgErr.Code == "42703"
}
