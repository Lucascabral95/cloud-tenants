import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import { BillingIdempotencyRecord, IdempotencyKeyRow, mapIdempotencyKeyRow } from "./billing.mapper";
import {
  INSERT_PENDING_IDEMPOTENCY_SQL,
  SELECT_IDEMPOTENCY_FOR_UPDATE_SQL,
  UPDATE_IDEMPOTENCY_COMPLETED_SQL
} from "./billing.queries";

@Injectable()
export class IdempotencyRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async reserve(
    operation: string,
    key: string,
    requestHash: string,
    expiresAt: Date,
    executor: DatabaseExecutor
  ): Promise<BillingIdempotencyRecord | null> {
    await this.databaseService.query(
      "billing.idempotency.insert-pending",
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
  ): Promise<BillingIdempotencyRecord | null> {
    const result = await this.databaseService.query<IdempotencyKeyRow>(
      "billing.idempotency.find-for-update",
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
      "billing.idempotency.mark-completed",
      UPDATE_IDEMPOTENCY_COMPLETED_SQL,
      [operation, key, responsePayload],
      executor
    );
  }
}
