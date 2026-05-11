INSERT INTO quota_rules (id, plan_code, metric, limit_value, is_unlimited)
VALUES
  (gen_random_uuid(), 'FREE', 'projects', 3, false),
  (gen_random_uuid(), 'FREE', 'users', 3, false),
  (gen_random_uuid(), 'FREE', 'monthly_requests', 1000, false),
  (gen_random_uuid(), 'PRO', 'projects', 30, false),
  (gen_random_uuid(), 'PRO', 'users', 10, false),
  (gen_random_uuid(), 'PRO', 'monthly_requests', 50000, false),
  (gen_random_uuid(), 'ENTERPRISE', 'projects', 100, false),
  (gen_random_uuid(), 'ENTERPRISE', 'users', 50, false),
  (gen_random_uuid(), 'ENTERPRISE', 'monthly_requests', 250000, false)
ON CONFLICT (plan_code, metric)
DO UPDATE SET
  limit_value = EXCLUDED.limit_value,
  is_unlimited = EXCLUDED.is_unlimited;
