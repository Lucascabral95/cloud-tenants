type PostgresErrorLike = Error & {
  code?: string;
  constraint?: string;
};

export class SagaPersistenceError extends Error {}

export class SagaAlreadyStartedError extends SagaPersistenceError {}

export class IdempotencyConflictError extends SagaPersistenceError {}

export function translateSagaStorageError(error: unknown): Error {
  const postgresError = error as PostgresErrorLike;
  if (!postgresError?.code) {
    return error instanceof Error ? error : new Error("unknown saga persistence error");
  }

  if (
    postgresError.code === "23505" &&
    postgresError.constraint === "saga_instances_saga_type_idempotency_key_key"
  ) {
    return new SagaAlreadyStartedError("saga was already started with the same idempotency key");
  }

  if (postgresError.code === "23503") {
    return new SagaPersistenceError("referenced saga record does not exist");
  }

  if (postgresError.code === "23514") {
    return new SagaPersistenceError("saga domain constraint violated");
  }

  return error instanceof Error ? error : new Error("unknown saga persistence error");
}
