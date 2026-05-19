export const INSERT_SAGA_INSTANCE_SQL = `
  INSERT INTO saga_instances (
    saga_type,
    aggregate_type,
    aggregate_id,
    status,
    idempotency_key,
    correlation_id,
    context,
    started_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, now())
  RETURNING
    id,
    saga_type,
    aggregate_type,
    aggregate_id,
    status,
    idempotency_key,
    correlation_id,
    context,
    result_payload,
    error_message,
    started_at,
    completed_at,
    created_at,
    updated_at
`;

export const SELECT_SAGA_INSTANCE_BY_TYPE_AND_IDEMPOTENCY_KEY_SQL = `
  SELECT
    id,
    saga_type,
    aggregate_type,
    aggregate_id,
    status,
    idempotency_key,
    correlation_id,
    context,
    result_payload,
    error_message,
    started_at,
    completed_at,
    created_at,
    updated_at
  FROM saga_instances
  WHERE saga_type = $1
    AND idempotency_key = $2
  FOR UPDATE
`;

export const SELECT_TENANT_ONBOARDING_BY_SLUG_FOR_UPDATE_SQL = `
  SELECT
    id,
    saga_type,
    aggregate_type,
    aggregate_id,
    status,
    idempotency_key,
    correlation_id,
    context,
    result_payload,
    error_message,
    started_at,
    completed_at,
    created_at,
    updated_at
  FROM saga_instances
  WHERE saga_type = 'TENANT_ONBOARDING'
    AND context->>'tenant_slug' = $1
    AND idempotency_key <> $2
    AND status NOT IN ('FAILED', 'COMPENSATED')
  ORDER BY created_at ASC
  LIMIT 1
  FOR UPDATE
`;

export const SELECT_TENANT_ONBOARDING_BY_OWNER_EMAIL_FOR_UPDATE_SQL = `
  SELECT
    id,
    saga_type,
    aggregate_type,
    aggregate_id,
    status,
    idempotency_key,
    correlation_id,
    context,
    result_payload,
    error_message,
    started_at,
    completed_at,
    created_at,
    updated_at
  FROM saga_instances
  WHERE saga_type = 'TENANT_ONBOARDING'
    AND context->>'owner_email' = $1
    AND idempotency_key <> $2
    AND status NOT IN ('FAILED', 'COMPENSATED')
  ORDER BY created_at ASC
  LIMIT 1
  FOR UPDATE
`;

export const UPDATE_SAGA_INSTANCE_COMPLETED_SQL = `
  UPDATE saga_instances
  SET status = $2,
      result_payload = $3::jsonb,
      completed_at = now(),
      updated_at = now()
  WHERE id = $1
`;

export const UPDATE_SAGA_INSTANCE_FAILED_SQL = `
  UPDATE saga_instances
  SET status = $2,
      error_message = $3,
      updated_at = now()
  WHERE id = $1
`;

export const INSERT_SAGA_STEP_SQL = `
  INSERT INTO saga_steps (
    saga_instance_id,
    name,
    sequence_no,
    status,
    attempts,
    request_payload
  )
  VALUES ($1, $2, $3, $4, $5, $6::jsonb)
  RETURNING
    id,
    saga_instance_id,
    name,
    sequence_no,
    status,
    attempts,
    request_payload,
    response_payload,
    error_message,
    started_at,
    completed_at,
    created_at,
    updated_at
`;

export const UPDATE_SAGA_STEP_RUNNING_SQL = `
  UPDATE saga_steps
  SET status = 'RUNNING',
      attempts = attempts + 1,
      started_at = now(),
      updated_at = now()
  WHERE id = $1
  RETURNING
    id,
    saga_instance_id,
    name,
    sequence_no,
    status,
    attempts,
    request_payload,
    response_payload,
    error_message,
    started_at,
    completed_at,
    created_at,
    updated_at
`;

export const UPDATE_SAGA_STEP_COMPLETED_SQL = `
  UPDATE saga_steps
  SET status = 'COMPLETED',
      response_payload = $2::jsonb,
      completed_at = now(),
      updated_at = now()
  WHERE id = $1
  RETURNING
    id,
    saga_instance_id,
    name,
    sequence_no,
    status,
    attempts,
    request_payload,
    response_payload,
    error_message,
    started_at,
    completed_at,
    created_at,
    updated_at
`;

export const UPDATE_SAGA_STEP_FAILED_SQL = `
  UPDATE saga_steps
  SET status = 'FAILED',
      error_message = $2,
      completed_at = now(),
      updated_at = now()
  WHERE id = $1
  RETURNING
    id,
    saga_instance_id,
    name,
    sequence_no,
    status,
    attempts,
    request_payload,
    response_payload,
    error_message,
    started_at,
    completed_at,
    created_at,
    updated_at
`;

export const INSERT_SAGA_STEP_ATTEMPT_SQL = `
  INSERT INTO saga_step_attempts (
    saga_step_id,
    attempt_number,
    request_payload,
    response_payload,
    error_message
  )
  VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)
`;

export const INSERT_SAGA_COMPENSATION_SQL = `
  INSERT INTO saga_compensations (
    saga_instance_id,
    step_name,
    status,
    attempts,
    payload,
    started_at
  )
  VALUES ($1, $2, $3, $4, $5::jsonb, now())
`;

export const INSERT_SAGA_TIMEOUT_SQL = `
  INSERT INTO saga_timeouts (
    saga_instance_id,
    step_name,
    execute_after,
    status
  )
  VALUES ($1, $2, $3, $4)
`;

export const INSERT_SAGA_EVENT_SQL = `
  INSERT INTO saga_events (
    saga_instance_id,
    event_type,
    payload
  )
  VALUES ($1, $2, $3::jsonb)
`;

export const INSERT_PENDING_IDEMPOTENCY_SQL = `
  INSERT INTO idempotency_keys (
    operation,
    key,
    request_hash,
    status,
    expires_at
  )
  VALUES ($1, $2, $3, 'PENDING', $4)
  ON CONFLICT (operation, key) DO NOTHING
`;

export const SELECT_IDEMPOTENCY_FOR_UPDATE_SQL = `
  SELECT operation, key, request_hash, response_payload, status, expires_at, created_at, updated_at
  FROM idempotency_keys
  WHERE operation = $1
    AND key = $2
  FOR UPDATE
`;

export const UPDATE_IDEMPOTENCY_COMPLETED_SQL = `
  UPDATE idempotency_keys
  SET status = 'COMPLETED',
      response_payload = $3::jsonb,
      updated_at = now()
  WHERE operation = $1
    AND key = $2
`;

export const INSERT_OUTBOX_EVENT_SQL = `
  INSERT INTO outbox_events (
    aggregate_type,
    aggregate_id,
    event_type,
    schema_version,
    payload,
    status,
    next_attempt_at
  )
  VALUES ($1, $2, $3, $4, $5::jsonb, 'PENDING', now())
`;
