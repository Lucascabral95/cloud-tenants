ALTER TABLE tenant_workspaces
  DROP CONSTRAINT IF EXISTS tenant_workspaces_status_check;

ALTER TABLE tenant_workspaces
  ADD CONSTRAINT tenant_workspaces_status_check
  CHECK (status IN ('ONBOARDING', 'ACTIVE', 'SUSPENDED', 'CANCELLED', 'ONBOARDING_FAILED'));
