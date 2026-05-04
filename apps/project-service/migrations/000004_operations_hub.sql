ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
  ADD COLUMN IF NOT EXISTS health TEXT NOT NULL DEFAULT 'ON_TRACK' CHECK (health IN ('ON_TRACK', 'AT_RISK', 'BLOCKED')),
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS owner_user_id UUID,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_projects_tenant_priority_status
  ON projects (tenant_id, priority, status);

CREATE INDEX IF NOT EXISTS idx_projects_tenant_health
  ON projects (tenant_id, health);

CREATE INDEX IF NOT EXISTS idx_projects_tenant_owner
  ON projects (tenant_id, owner_user_id);

CREATE TABLE IF NOT EXISTS project_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'TODO' CHECK (status IN ('TODO', 'DONE')),
  assignee_user_id UUID,
  due_date DATE,
  position INTEGER NOT NULL DEFAULT 0,
  created_by UUID NOT NULL,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_tasks_tenant_project_status
  ON project_tasks (tenant_id, project_id, status, position);

CREATE TABLE IF NOT EXISTS project_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_notes_tenant_project_created_at
  ON project_notes (tenant_id, project_id, created_at DESC);

ALTER TABLE project_label_assignments
  ADD COLUMN IF NOT EXISTS tenant_id UUID;

UPDATE project_label_assignments pla
SET tenant_id = p.tenant_id
FROM projects p
WHERE pla.project_id = p.id
  AND pla.tenant_id IS NULL;

ALTER TABLE project_label_assignments
  ALTER COLUMN tenant_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_project_label_assignments_tenant
  ON project_label_assignments (tenant_id, label_id);

CREATE INDEX IF NOT EXISTS idx_project_labels_tenant_created_at
  ON project_labels (tenant_id, created_at DESC);
