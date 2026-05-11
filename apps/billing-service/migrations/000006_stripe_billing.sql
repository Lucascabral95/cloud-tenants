ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_price_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_checkout_session_id TEXT;

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS provider_invoice_id TEXT;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS provider_payment_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_stripe_subscription_id
  ON subscriptions (stripe_subscription_id)
  WHERE stripe_subscription_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_customer_id
  ON subscriptions (stripe_customer_id)
  WHERE stripe_customer_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_provider_invoice_id
  ON invoices (provider_invoice_id)
  WHERE provider_invoice_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_provider_payment_id
  ON payments (provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

UPDATE plans
SET
  is_customizable = false,
  max_projects = CASE code
    WHEN 'FREE' THEN 3
    WHEN 'PRO' THEN 30
    WHEN 'ENTERPRISE' THEN 100
    ELSE max_projects
  END,
  max_users = CASE code
    WHEN 'FREE' THEN 3
    WHEN 'PRO' THEN 10
    WHEN 'ENTERPRISE' THEN 50
    ELSE max_users
  END,
  monthly_requests = CASE code
    WHEN 'FREE' THEN 1000
    WHEN 'PRO' THEN 50000
    WHEN 'ENTERPRISE' THEN 250000
    ELSE monthly_requests
  END,
  monthly_amount_cents = CASE code
    WHEN 'FREE' THEN 0
    WHEN 'PRO' THEN 2000
    WHEN 'ENTERPRISE' THEN 5000
    ELSE monthly_amount_cents
  END,
  currency = 'USD',
  updated_at = now()
WHERE code IN ('FREE', 'PRO', 'ENTERPRISE');

INSERT INTO plan_limits (plan_code, metric, limit_value, is_unlimited)
VALUES
  ('FREE', 'projects', 3, false),
  ('FREE', 'users', 3, false),
  ('FREE', 'monthly_requests', 1000, false),
  ('PRO', 'projects', 30, false),
  ('PRO', 'users', 10, false),
  ('PRO', 'monthly_requests', 50000, false),
  ('ENTERPRISE', 'projects', 100, false),
  ('ENTERPRISE', 'users', 50, false),
  ('ENTERPRISE', 'monthly_requests', 250000, false)
ON CONFLICT (plan_code, metric)
DO UPDATE SET
  limit_value = EXCLUDED.limit_value,
  is_unlimited = EXCLUDED.is_unlimited;

INSERT INTO plan_features (plan_code, feature_key, feature_value)
VALUES
  ('PRO', 'audit_export', '{"enabled": true}'::jsonb),
  ('PRO', 'sso', '{"enabled": false}'::jsonb),
  ('ENTERPRISE', 'audit_export', '{"enabled": true}'::jsonb),
  ('ENTERPRISE', 'sso', '{"enabled": true}'::jsonb)
ON CONFLICT (plan_code, feature_key)
DO UPDATE SET feature_value = EXCLUDED.feature_value;
