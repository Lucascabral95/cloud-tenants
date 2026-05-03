CREATE TABLE IF NOT EXISTS saga_instances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  saga_type TEXT NOT NULL,
  aggregate_type TEXT,
  aggregate_id UUID,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'COMPENSATING', 'COMPENSATED', 'COMPENSATION_FAILED')),
  idempotency_key TEXT NOT NULL,
  correlation_id TEXT,
  context JSONB NOT NULL DEFAULT '{}'::jsonb,
  result_payload JSONB,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (saga_type, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_saga_instances_status_created_at
  ON saga_instances (status, created_at DESC);

CREATE TABLE IF NOT EXISTS saga_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  saga_instance_id UUID NOT NULL REFERENCES saga_instances(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sequence_no INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'COMPENSATING', 'COMPENSATED')),
  attempts INTEGER NOT NULL DEFAULT 0,
  request_payload JSONB,
  response_payload JSONB,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (saga_instance_id, name)
);

CREATE INDEX IF NOT EXISTS idx_saga_steps_instance_sequence
  ON saga_steps (saga_instance_id, sequence_no);

CREATE TABLE IF NOT EXISTS saga_step_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  saga_step_id UUID NOT NULL REFERENCES saga_steps(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL,
  request_payload JSONB,
  response_payload JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (saga_step_id, attempt_number)
);

CREATE TABLE IF NOT EXISTS saga_compensations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  saga_instance_id UUID NOT NULL REFERENCES saga_instances(id) ON DELETE CASCADE,
  step_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED')),
  attempts INTEGER NOT NULL DEFAULT 0,
  payload JSONB,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_saga_compensations_instance_created_at
  ON saga_compensations (saga_instance_id, created_at DESC);

CREATE TABLE IF NOT EXISTS saga_timeouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  saga_instance_id UUID NOT NULL REFERENCES saga_instances(id) ON DELETE CASCADE,
  step_name TEXT,
  execute_after TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'EXECUTED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  handled_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_saga_timeouts_status_execute_after
  ON saga_timeouts (status, execute_after);

CREATE TABLE IF NOT EXISTS saga_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  saga_instance_id UUID NOT NULL REFERENCES saga_instances(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_saga_events_instance_created_at
  ON saga_events (saga_instance_id, created_at DESC);
