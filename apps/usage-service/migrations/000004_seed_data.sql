INSERT INTO quota_rules (id, plan_code, metric, limit_value)
VALUES
  (gen_random_uuid(), 'FREE', 'projects', 3),
  (gen_random_uuid(), 'FREE', 'users', 3),
  (gen_random_uuid(), 'FREE', 'monthly_requests', 1000),
  (gen_random_uuid(), 'PRO', 'projects', 50),
  (gen_random_uuid(), 'PRO', 'users', 25),
  (gen_random_uuid(), 'PRO', 'monthly_requests', 100000),
  (gen_random_uuid(), 'ENTERPRISE', 'projects', 0),
  (gen_random_uuid(), 'ENTERPRISE', 'users', 0),
  (gen_random_uuid(), 'ENTERPRISE', 'monthly_requests', 0)
ON CONFLICT (plan_code, metric) DO UPDATE
SET
  limit_value = EXCLUDED.limit_value;

INSERT INTO rate_limit_rules (id, scope, key, requests_per_minute, burst_capacity)
VALUES
  (gen_random_uuid(), 'GLOBAL', 'default', 3000, 500),
  (gen_random_uuid(), 'TENANT', 'default', 1200, 200),
  (gen_random_uuid(), 'IP', 'default', 300, 60)
ON CONFLICT (scope, key) DO UPDATE
SET
  requests_per_minute = EXCLUDED.requests_per_minute,
  burst_capacity = EXCLUDED.burst_capacity,
  updated_at = now();
