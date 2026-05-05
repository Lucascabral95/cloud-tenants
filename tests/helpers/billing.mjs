import { execute } from "./postgres.mjs";

export async function ensureActiveSubscription(tenantId, planCode = "FREE") {
  await execute(
    "billing_db",
    `
      UPDATE subscriptions
      SET status = 'CANCELLED',
          cancelled_at = now(),
          updated_at = now()
      WHERE tenant_id = $1::uuid
        AND status IN ('TRIALING', 'ACTIVE', 'PAST_DUE', 'SUSPENDED')
    `,
    [tenantId]
  );

  const result = await execute(
    "billing_db",
    `
      INSERT INTO subscriptions (
        tenant_id,
        plan_code,
        status,
        billing_cycle,
        current_period_start,
        current_period_end,
        created_at,
        updated_at
      )
      VALUES (
        $1::uuid,
        $2,
        'ACTIVE',
        'MONTHLY',
        now(),
        now() + interval '30 days',
        now(),
        now()
      )
      RETURNING id::text AS id
    `,
    [tenantId, planCode]
  );

  return result.rows[0]?.id ?? null;
}
