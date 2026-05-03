type PostgresErrorLike = Error & {
  code?: string;
  constraint?: string;
};

export class AuthPersistenceError extends Error {}

export class EmailAlreadyExistsError extends AuthPersistenceError {}

export class TenantMembershipAlreadyExistsError extends AuthPersistenceError {}

export class IdempotencyConflictError extends AuthPersistenceError {}

export class IdempotencyOperationInProgressError extends AuthPersistenceError {}

export function translateAuthStorageError(error: unknown): Error {
  const postgresError = error as PostgresErrorLike;
  if (!postgresError?.code) {
    return error instanceof Error ? error : new Error("unknown auth persistence error");
  }

  if (postgresError.code === "23505" && postgresError.constraint === "users_email_key") {
    return new EmailAlreadyExistsError("user email already exists");
  }

  if (
    postgresError.code === "23505" &&
    postgresError.constraint === "tenant_memberships_user_id_tenant_id_key"
  ) {
    return new TenantMembershipAlreadyExistsError("tenant membership already exists");
  }

  if (postgresError.code === "23503") {
    return new AuthPersistenceError("referenced auth record does not exist");
  }

  if (postgresError.code === "23514") {
    return new AuthPersistenceError("auth domain constraint violated");
  }

  return error instanceof Error ? error : new Error("unknown auth persistence error");
}
