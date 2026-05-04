CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_created_id
  ON audit_logs (tenant_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_action_created_id
  ON audit_logs (tenant_id, action, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_entity_type_created_id
  ON audit_logs (tenant_id, entity_type, created_at DESC, id DESC)
  WHERE entity_type IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_actor_created_id
  ON audit_logs (tenant_id, actor_user_id, created_at DESC, id DESC)
  WHERE actor_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_entity_lookup_created_id
  ON audit_logs (tenant_id, entity_type, entity_id, created_at DESC, id DESC)
  WHERE entity_type IS NOT NULL AND entity_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_correlation_id
  ON audit_logs (tenant_id, correlation_id)
  WHERE correlation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_trace_id
  ON audit_logs (tenant_id, trace_id)
  WHERE trace_id IS NOT NULL;
