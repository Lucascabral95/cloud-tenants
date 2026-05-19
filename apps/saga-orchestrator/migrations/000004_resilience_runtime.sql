ALTER TABLE saga_steps
  ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_saga_steps_status_next_attempt_at
  ON saga_steps (status, next_attempt_at);
