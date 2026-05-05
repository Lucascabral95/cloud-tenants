package application

import "testing"

func TestNewAuditLogRejectsInvalidInput(t *testing.T) {
	t.Parallel()

	service := NewService()
	_, err := service.NewAuditLog(AppendAuditLogCommand{
		ID:       "",
		TenantID: "tenant-1",
		Action:   "PROJECT_CREATED",
	})
	if err != ErrInvalidAuditLog {
		t.Fatalf("expected ErrInvalidAuditLog, got %v", err)
	}
}

func TestNewAuditLogBuildsEntityWithTrimmedAction(t *testing.T) {
	t.Parallel()

	service := NewService()
	log, err := service.NewAuditLog(AppendAuditLogCommand{
		ID:            "log-1",
		TenantID:      "tenant-1",
		ActorUserID:   "user-1",
		Action:        "  PROJECT_CREATED  ",
		EntityType:    "project",
		EntityID:      "project-1",
		MetadataJSON:  `{"name":"Roadmap"}`,
		CorrelationID: "corr-1",
		TraceID:       "trace-1",
	})
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if log.Action != "PROJECT_CREATED" {
		t.Fatalf("unexpected action %q", log.Action)
	}
	if log.CreatedAt.IsZero() {
		t.Fatal("expected CreatedAt to be initialized")
	}
}
