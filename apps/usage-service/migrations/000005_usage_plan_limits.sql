ALTER TABLE quota_rules
  ADD COLUMN IF NOT EXISTS is_unlimited BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE tenant_plan_limits
  ADD COLUMN IF NOT EXISTS is_unlimited BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE usage_events
  ALTER COLUMN source_id TYPE TEXT
  USING source_id::text;

CREATE INDEX IF NOT EXISTS idx_usage_events_tenant_occurred_at
  ON usage_events (tenant_id, occurred_at DESC);

UPDATE quota_rules
SET is_unlimited = true
WHERE plan_code = 'ENTERPRISE';

UPDATE quota_rules
SET is_unlimited = false
WHERE plan_code IN ('FREE', 'PRO');
