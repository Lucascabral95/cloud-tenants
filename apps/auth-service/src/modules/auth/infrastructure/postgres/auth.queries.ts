export const SELECT_USER_BY_EMAIL_SQL = `
  SELECT id, email, full_name, status, created_at, updated_at
  FROM users
  WHERE email = $1
    AND deleted_at IS NULL
`;

export const INSERT_USER_SQL = `
  INSERT INTO users (email, full_name, status)
  VALUES ($1, $2, $3)
  RETURNING id, email, full_name, status, created_at, updated_at
`;

export const INSERT_CREDENTIAL_SQL = `
  INSERT INTO credentials (
    user_id,
    password_hash,
    password_algorithm,
    password_version,
    last_rotated_at
  )
  VALUES ($1, $2, $3, $4, now())
`;

export const INSERT_OWNER_MEMBERSHIP_SQL = `
  INSERT INTO tenant_memberships (
    user_id,
    tenant_id,
    role,
    status,
    joined_at,
    metadata
  )
  VALUES ($1, $2, $3, $4, now(), $5::jsonb)
  RETURNING id, user_id, tenant_id, role, status, created_at, updated_at
`;

export const SELECT_ACTIVE_MEMBERSHIP_SQL = `
  SELECT id, user_id, tenant_id, role, status, created_at, updated_at
  FROM tenant_memberships
  WHERE user_id = $1
    AND tenant_id = $2
    AND status = 'ACTIVE'
`;

export const SELECT_ACTIVE_REFRESH_SESSION_BY_TOKEN_HASH_SQL = `
  SELECT id, user_id, tenant_id, token_hash, status, expires_at, created_at
  FROM refresh_sessions
  WHERE token_hash = $1
    AND status = 'ACTIVE'
    AND revoked_at IS NULL
    AND expires_at > now()
`;

export const INSERT_REFRESH_SESSION_SQL = `
  INSERT INTO refresh_sessions (
    user_id,
    tenant_id,
    token_hash,
    session_fingerprint,
    ip_address,
    user_agent,
    status,
    expires_at,
    last_used_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', $7, now())
  RETURNING id, user_id, tenant_id, token_hash, status, expires_at, created_at
`;

export const SELECT_PENDING_INVITATION_BY_EMAIL_SQL = `
  SELECT id, tenant_id, email, role, status, expires_at, created_at
  FROM invitations
  WHERE tenant_id = $1
    AND email = $2
    AND status = 'PENDING'
`;

export const INSERT_AUTH_EVENT_SQL = `
  INSERT INTO auth_events (
    tenant_id,
    user_id,
    event_type,
    payload,
    correlation_id,
    trace_id
  )
  VALUES ($1, $2, $3, $4::jsonb, $5, $6)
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
