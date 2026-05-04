ALTER TABLE plans
  ADD COLUMN IF NOT EXISTS monthly_amount_cents INTEGER NOT NULL DEFAULT 0;

ALTER TABLE plans
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD';

UPDATE plans
SET monthly_amount_cents = CASE code
      WHEN 'FREE' THEN 0
      WHEN 'PRO' THEN 2900
      WHEN 'ENTERPRISE' THEN 0
      ELSE monthly_amount_cents
    END,
    currency = 'USD',
    updated_at = now();
