type PostgresErrorLike = Error & {
  code?: string;
  constraint?: string;
};

export class BillingPersistenceError extends Error {}

export class PlanNotFoundError extends BillingPersistenceError {}

export class SubscriptionNotFoundError extends BillingPersistenceError {}

export class ActiveSubscriptionConflictError extends BillingPersistenceError {}

export class IdempotencyConflictError extends BillingPersistenceError {}

export function translateBillingStorageError(error: unknown): Error {
  const postgresError = error as PostgresErrorLike;
  if (!postgresError?.code) {
    return error instanceof Error ? error : new Error("unknown billing persistence error");
  }

  if (
    postgresError.code === "23505" &&
    postgresError.constraint === "uq_subscriptions_tenant_active"
  ) {
    return new ActiveSubscriptionConflictError("tenant already has an active subscription");
  }

  if (postgresError.code === "23505" && postgresError.constraint === "invoices_number_key") {
    return new BillingPersistenceError("invoice number already exists");
  }

  if (postgresError.code === "23503") {
    return new BillingPersistenceError("referenced billing record does not exist");
  }

  if (postgresError.code === "23514") {
    return new BillingPersistenceError("billing domain constraint violated");
  }

  return error instanceof Error ? error : new Error("unknown billing persistence error");
}
