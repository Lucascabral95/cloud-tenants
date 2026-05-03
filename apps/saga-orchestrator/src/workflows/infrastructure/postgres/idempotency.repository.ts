import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../infrastructure/database/database.types";
import {
  mapSagaIdempotencyKeyRow,
  SagaIdempotencyKeyRow,
  SagaIdempotencyRecord
} from "./saga.mapper";
import {
  INSERT_PENDING_IDEMPOTENCY_SQL,
  SELECT_IDEMPOTENCY_FOR_UPDATE_SQL,
  UPDATE_IDEMPOTENCY_COMPLETED_SQL
} from "./saga.queries";

@Injectable()
export class IdempotencyRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async reserve(
    operation: string,
    key: string,
    requestHash: string,
    expiresAt: Date,
    executor: DatabaseExecutor
  ): Promise<SagaIdempotencyRecord | null> {
    await this.databaseService.query(
      "saga.idempotency.insert-pending",
      INSERT_PENDING_IDEMPOTENCY_SQL,
      [operation, key, requestHash, expiresAt],
      executor
    );

    return this.getForUpdate(operation, key, executor);
  }

  async getForUpdate(
    operation: string,
    key: string,
    executor: DatabaseExecutor
  ): Promise<SagaIdempotencyRecord | null> {
    const result = await this.databaseService.query<SagaIdempotencyKeyRow>(
      "saga.idempotency.find-for-update",
      SELECT_IDEMPOTENCY_FOR_UPDATE_SQL,
      [operation, key],
      executor
    );

    return result.rowCount === 0 ? null : mapSagaIdempotencyKeyRow(result.rows[0]);
  }

  async markCompleted(
    operation: string,
    key: string,
    responsePayload: Record<string, unknown>,
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "saga.idempotency.mark-completed",
      UPDATE_IDEMPOTENCY_COMPLETED_SQL,
      [operation, key, responsePayload],
      executor
    );
  }
}
