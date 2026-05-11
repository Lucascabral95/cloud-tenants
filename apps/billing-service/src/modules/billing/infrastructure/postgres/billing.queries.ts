export const SELECT_ACTIVE_PLAN_BY_CODE_SQL = `
  SELECT
    id,
    code,
    name,
    description,
    is_active,
    is_customizable,
    max_projects,
    max_users,
    monthly_requests,
    monthly_amount_cents,
    currency,
    created_at,
    updated_at
  FROM plans
  WHERE code = $1
    AND is_active = true
`;

export const SELECT_ACTIVE_PLANS_SQL = `
  SELECT
    id,
    code,
    name,
    description,
    is_active,
    is_customizable,
    max_projects,
    max_users,
    monthly_requests,
    monthly_amount_cents,
    currency,
    created_at,
    updated_at
  FROM plans
  WHERE is_active = true
  ORDER BY
    CASE code
      WHEN 'FREE' THEN 1
      WHEN 'PRO' THEN 2
      WHEN 'ENTERPRISE' THEN 3
      ELSE 99
    END ASC,
    created_at ASC
`;

export const SELECT_PLAN_LIMITS_BY_PLAN_CODE_SQL = `
  SELECT
    plan_code,
    metric,
    limit_value,
    is_unlimited
  FROM plan_limits
  WHERE plan_code = $1
  ORDER BY metric ASC
`;

export const SELECT_PLAN_FEATURES_BY_PLAN_CODE_SQL = `
  SELECT
    plan_code,
    feature_key,
    feature_value
  FROM plan_features
  WHERE plan_code = $1
  ORDER BY feature_key ASC
`;

export const SELECT_CURRENT_SUBSCRIPTION_BY_TENANT_SQL = `
  SELECT
    id,
    tenant_id,
    plan_code,
    status,
    billing_cycle,
    starts_at,
    trial_ends_at,
    current_period_start,
    current_period_end,
    cancelled_at,
    cancellation_reason,
    stripe_customer_id,
    stripe_subscription_id,
    stripe_price_id,
    stripe_checkout_session_id,
    created_at,
    updated_at
  FROM subscriptions
  WHERE tenant_id = $1
    AND status IN ('TRIALING', 'ACTIVE', 'PAST_DUE', 'SUSPENDED')
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE
`;

export const INSERT_SUBSCRIPTION_SQL = `
  INSERT INTO subscriptions (
    tenant_id,
    plan_code,
    status,
    billing_cycle,
    starts_at,
    current_period_start,
    current_period_end
  )
  VALUES ($1, $2, $3, $4, now(), now(), $5)
  RETURNING
    id,
    tenant_id,
    plan_code,
    status,
    billing_cycle,
    starts_at,
    trial_ends_at,
    current_period_start,
    current_period_end,
    cancelled_at,
    cancellation_reason,
    stripe_customer_id,
    stripe_subscription_id,
    stripe_price_id,
    stripe_checkout_session_id,
    created_at,
    updated_at
`;

export const UPDATE_SUBSCRIPTION_PLAN_SQL = `
  UPDATE subscriptions
  SET plan_code = $2,
      status = $3,
      billing_cycle = $4,
      current_period_start = now(),
      current_period_end = $5,
      updated_at = now()
  WHERE id = $1
  RETURNING
    id,
    tenant_id,
    plan_code,
    status,
    billing_cycle,
    starts_at,
    trial_ends_at,
    current_period_start,
    current_period_end,
    cancelled_at,
    cancellation_reason,
    stripe_customer_id,
    stripe_subscription_id,
    stripe_price_id,
    stripe_checkout_session_id,
    created_at,
    updated_at
`;

export const SELECT_SUBSCRIPTION_BY_STRIPE_SUBSCRIPTION_ID_SQL = `
  SELECT
    id,
    tenant_id,
    plan_code,
    status,
    billing_cycle,
    starts_at,
    trial_ends_at,
    current_period_start,
    current_period_end,
    cancelled_at,
    cancellation_reason,
    stripe_customer_id,
    stripe_subscription_id,
    stripe_price_id,
    stripe_checkout_session_id,
    created_at,
    updated_at
  FROM subscriptions
  WHERE stripe_subscription_id = $1
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE
`;

export const UPDATE_SUBSCRIPTION_STRIPE_CHECKOUT_SQL = `
  UPDATE subscriptions
  SET stripe_customer_id = COALESCE($2, stripe_customer_id),
      stripe_subscription_id = COALESCE($3, stripe_subscription_id),
      stripe_price_id = COALESCE($4, stripe_price_id),
      stripe_checkout_session_id = COALESCE($5, stripe_checkout_session_id),
      updated_at = now()
  WHERE id = $1
  RETURNING
    id,
    tenant_id,
    plan_code,
    status,
    billing_cycle,
    starts_at,
    trial_ends_at,
    current_period_start,
    current_period_end,
    cancelled_at,
    cancellation_reason,
    stripe_customer_id,
    stripe_subscription_id,
    stripe_price_id,
    stripe_checkout_session_id,
    created_at,
    updated_at
`;

export const UPDATE_SUBSCRIPTION_FROM_STRIPE_SQL = `
  UPDATE subscriptions
  SET plan_code = $2,
      status = $3,
      billing_cycle = $4,
      current_period_start = $5,
      current_period_end = $6,
      cancelled_at = $7,
      cancellation_reason = $8,
      stripe_customer_id = COALESCE($9, stripe_customer_id),
      stripe_subscription_id = COALESCE($10, stripe_subscription_id),
      stripe_price_id = COALESCE($11, stripe_price_id),
      stripe_checkout_session_id = COALESCE($12, stripe_checkout_session_id),
      updated_at = now()
  WHERE id = $1
  RETURNING
    id,
    tenant_id,
    plan_code,
    status,
    billing_cycle,
    starts_at,
    trial_ends_at,
    current_period_start,
    current_period_end,
    cancelled_at,
    cancellation_reason,
    stripe_customer_id,
    stripe_subscription_id,
    stripe_price_id,
    stripe_checkout_session_id,
    created_at,
    updated_at
`;

export const INSERT_SUBSCRIPTION_PLAN_HISTORY_SQL = `
  INSERT INTO subscription_plan_history (
    tenant_id,
    subscription_id,
    old_plan_code,
    new_plan_code,
    change_reason,
    changed_by,
    correlation_id
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7)
`;

export const INSERT_INVOICE_SQL = `
  INSERT INTO invoices (
    tenant_id,
    subscription_id,
    number,
    currency,
    status,
    amount_cents,
    subtotal_cents,
    tax_cents,
    total_cents,
    issued_at,
    due_at,
    paid_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now(), $10, $11)
  RETURNING
    id,
    tenant_id,
    subscription_id,
    number,
    currency,
    status,
    amount_cents,
    subtotal_cents,
    tax_cents,
    total_cents,
    issued_at,
    due_at,
    paid_at,
    provider_invoice_id,
    created_at,
    updated_at
`;

export const SELECT_RECENT_INVOICES_BY_TENANT_SQL = `
  SELECT
    id,
    tenant_id,
    subscription_id,
    number,
    currency,
    status,
    amount_cents,
    subtotal_cents,
    tax_cents,
    total_cents,
    issued_at,
    due_at,
    paid_at,
    provider_invoice_id,
    created_at,
    updated_at
  FROM invoices
  WHERE tenant_id = $1
  ORDER BY issued_at DESC
  LIMIT $2
`;

export const UPSERT_PROVIDER_INVOICE_SQL = `
  INSERT INTO invoices (
    tenant_id,
    subscription_id,
    number,
    currency,
    status,
    amount_cents,
    subtotal_cents,
    tax_cents,
    total_cents,
    issued_at,
    due_at,
    paid_at,
    provider_invoice_id
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
  ON CONFLICT (provider_invoice_id)
  WHERE provider_invoice_id IS NOT NULL
  DO UPDATE SET
    status = EXCLUDED.status,
    amount_cents = EXCLUDED.amount_cents,
    subtotal_cents = EXCLUDED.subtotal_cents,
    tax_cents = EXCLUDED.tax_cents,
    total_cents = EXCLUDED.total_cents,
    due_at = EXCLUDED.due_at,
    paid_at = COALESCE(EXCLUDED.paid_at, invoices.paid_at),
    updated_at = now()
  RETURNING
    id,
    tenant_id,
    subscription_id,
    number,
    currency,
    status,
    amount_cents,
    subtotal_cents,
    tax_cents,
    total_cents,
    issued_at,
    due_at,
    paid_at,
    provider_invoice_id,
    created_at,
    updated_at
`;

export const INSERT_PAYMENT_SQL = `
  INSERT INTO payments (
    tenant_id,
    invoice_id,
    provider,
    amount_cents,
    currency,
    status,
    captured_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7)
  RETURNING
    id,
    tenant_id,
    invoice_id,
    provider,
    amount_cents,
    currency,
    status,
    captured_at,
    refunded_at,
    provider_payment_id,
    created_at,
    updated_at
`;

export const UPSERT_PROVIDER_PAYMENT_SQL = `
  INSERT INTO payments (
    tenant_id,
    invoice_id,
    provider,
    amount_cents,
    currency,
    status,
    captured_at,
    provider_payment_id
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  ON CONFLICT (provider_payment_id)
  WHERE provider_payment_id IS NOT NULL
  DO UPDATE SET
    status = EXCLUDED.status,
    amount_cents = EXCLUDED.amount_cents,
    captured_at = COALESCE(EXCLUDED.captured_at, payments.captured_at),
    updated_at = now()
  RETURNING
    id,
    tenant_id,
    invoice_id,
    provider,
    amount_cents,
    currency,
    status,
    captured_at,
    refunded_at,
    provider_payment_id,
    created_at,
    updated_at
`;

export const INSERT_PAYMENT_ATTEMPT_SQL = `
  INSERT INTO payment_attempts (
    payment_id,
    attempt_number,
    status,
    failure_code,
    failure_message,
    provider_response,
    processed_at
  )
  VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
  ON CONFLICT (payment_id, attempt_number) DO NOTHING
`;

export const SELECT_WEBHOOK_EVENT_BY_PROVIDER_AND_EXTERNAL_ID_SQL = `
  SELECT id, provider, external_id, event_type, status, processed_at, created_at
  FROM webhook_events
  WHERE provider = $1
    AND external_id = $2
`;

export const INSERT_WEBHOOK_EVENT_SQL = `
  INSERT INTO webhook_events (
    provider,
    external_id,
    event_type,
    payload,
    signature,
    status,
    processed_at
  )
  VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)
  RETURNING id, provider, external_id, event_type, status, processed_at, created_at
`;

export const UPDATE_WEBHOOK_EVENT_STATUS_SQL = `
  UPDATE webhook_events
  SET status = $3,
      processed_at = $4
  WHERE provider = $1
    AND external_id = $2
`;

export const INSERT_BILLING_EVENT_SQL = `
  INSERT INTO billing_events (
    tenant_id,
    type,
    payload,
    correlation_id,
    trace_id
  )
  VALUES ($1, $2, $3::jsonb, $4, $5)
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
