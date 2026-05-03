CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS quota_rules (
  id UUID PRIMARY KEY,
  plan_code TEXT NOT NULL,
  metric TEXT NOT NULL,
  limit_value BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (plan_code, metric)
);

CREATE TABLE IF NOT EXISTS tenant_plan_limits (
  tenant_id UUID NOT NULL,
  metric TEXT NOT NULL,
  limit_value BIGINT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, metric)
);

CREATE TABLE IF NOT EXISTS tenant_usage_counters (
  tenant_id UUID NOT NULL,
  metric TEXT NOT NULL,
  period TEXT NOT NULL,
  value BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, metric, period)
);

CREATE TABLE IF NOT EXISTS monthly_usage_snapshots (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  metric TEXT NOT NULL,
  period TEXT NOT NULL,
  value BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, metric, period)
);
