INSERT INTO plans (code, name, description, is_active, is_customizable, max_projects, max_users, monthly_requests)
VALUES
  ('FREE', 'Free', 'Starter plan for small tenants.', true, false, 3, 3, 1000),
  ('PRO', 'Pro', 'Growth plan for scaling product teams.', true, false, 50, 25, 100000),
  ('ENTERPRISE', 'Enterprise', 'Custom plan with negotiated limits and controls.', true, true, 0, 0, 0)
ON CONFLICT (code) DO UPDATE
SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = EXCLUDED.is_active,
  is_customizable = EXCLUDED.is_customizable,
  max_projects = EXCLUDED.max_projects,
  max_users = EXCLUDED.max_users,
  monthly_requests = EXCLUDED.monthly_requests,
  updated_at = now();

INSERT INTO plan_limits (plan_code, metric, limit_value, is_unlimited)
VALUES
  ('FREE', 'projects', 3, false),
  ('FREE', 'users', 3, false),
  ('FREE', 'monthly_requests', 1000, false),
  ('PRO', 'projects', 50, false),
  ('PRO', 'users', 25, false),
  ('PRO', 'monthly_requests', 100000, false),
  ('ENTERPRISE', 'projects', 0, true),
  ('ENTERPRISE', 'users', 0, true),
  ('ENTERPRISE', 'monthly_requests', 0, true)
ON CONFLICT (plan_code, metric) DO UPDATE
SET
  limit_value = EXCLUDED.limit_value,
  is_unlimited = EXCLUDED.is_unlimited,
  updated_at = now();

INSERT INTO plan_features (plan_code, feature_key, feature_value)
VALUES
  ('FREE', 'audit_export', '{"enabled": false}'::jsonb),
  ('FREE', 'sso', '{"enabled": false}'::jsonb),
  ('PRO', 'audit_export', '{"enabled": true}'::jsonb),
  ('PRO', 'sso', '{"enabled": false}'::jsonb),
  ('ENTERPRISE', 'audit_export', '{"enabled": true}'::jsonb),
  ('ENTERPRISE', 'sso', '{"enabled": true}'::jsonb)
ON CONFLICT (plan_code, feature_key) DO UPDATE
SET
  feature_value = EXCLUDED.feature_value;
