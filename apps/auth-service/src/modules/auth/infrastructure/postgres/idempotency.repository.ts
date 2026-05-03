import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import { AuthIdempotencyRecord, IdempotencyKeyRow, mapIdempotencyKeyRow } from "./auth.mapper";
import {
  INSERT_PENDING_IDEMPOTENCY_SQL,
  SELECT_IDEMPOTENCY_FOR_UPDATE_SQL,
  UPDATE_IDEMPOTENCY_COMPLETED_SQL
} from "./auth.queries";

@Injectable()
export class IdempotencyRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async reserve(
    operation: string,
    key: string,
    requestHash: string,
    expiresAt: Date,
    executor: DatabaseExecutor
  ): Promise<AuthIdempotencyRecord | null> {
    await this.databaseService.query(
      "auth.idempotency.insert-pending",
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
  ): Promise<AuthIdempotencyRecord | null> {
    const result = await this.databaseService.query<IdempotencyKeyRow>(
      "auth.idempotency.find-for-update",
      SELECT_IDEMPOTENCY_FOR_UPDATE_SQL,
      [operation, key],
      executor
    );

    return result.rowCount === 0 ? null : mapIdempotencyKeyRow(result.rows[0]);
  }

  async markCompleted(
    operation: string,
    key: string,
    responsePayload: Record<string, unknown>,
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "auth.idempotency.mark-completed",
      UPDATE_IDEMPOTENCY_COMPLETED_SQL,
      [operation, key, responsePayload],
      executor
    );
  }
}
