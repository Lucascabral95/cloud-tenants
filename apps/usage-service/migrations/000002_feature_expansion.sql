CREATE TABLE IF NOT EXISTS usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  metric TEXT NOT NULL,
  period TEXT NOT NULL,
  delta BIGINT NOT NULL,
  source TEXT NOT NULL,
  source_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_usage_events_tenant_metric_occurred_at
  ON usage_events (tenant_id, metric, occurred_at DESC);

CREATE TABLE IF NOT EXISTS rate_limit_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope TEXT NOT NULL CHECK (scope IN ('GLOBAL', 'TENANT', 'IP')),
  key TEXT NOT NULL,
  requests_per_minute BIGINT NOT NULL,
  burst_capacity BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (scope, key)
);

CREATE TABLE IF NOT EXISTS rate_limit_overrides (
  tenant_id UUID NOT NULL,
  rule_key TEXT NOT NULL,
  requests_per_minute BIGINT NOT NULL,
  burst_capacity BIGINT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, rule_key)
);

CREATE TABLE IF NOT EXISTS usage_limit_notifications (
  tenant_id UUID NOT NULL,
  metric TEXT NOT NULL,
  period TEXT NOT NULL,
  last_notified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  cooldown_until TIMESTAMPTZ,
  PRIMARY KEY (tenant_id, metric, period)
);
