import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../infrastructure/database/database.types";
import { mapSagaInstanceRow, SagaInstanceRecord, SagaInstanceRow } from "./saga.mapper";
import {
  INSERT_SAGA_INSTANCE_SQL,
  SELECT_SAGA_INSTANCE_BY_TYPE_AND_IDEMPOTENCY_KEY_SQL,
  SELECT_TENANT_ONBOARDING_BY_OWNER_EMAIL_FOR_UPDATE_SQL,
  SELECT_TENANT_ONBOARDING_BY_SLUG_FOR_UPDATE_SQL,
  UPDATE_SAGA_INSTANCE_COMPLETED_SQL,
  UPDATE_SAGA_INSTANCE_FAILED_SQL
} from "./saga.queries";
import { translateSagaStorageError } from "./saga.errors";

@Injectable()
export class SagaInstancesRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async createRunningInstance(
    input: {
      sagaType: string;
      aggregateType: string | null;
      aggregateId: string | null;
      status: string;
      idempotencyKey: string;
      correlationId: string;
      context: Record<string, unknown>;
    },
    executor: DatabaseExecutor
  ): Promise<SagaInstanceRecord> {
    try {
      const result = await this.databaseService.query<SagaInstanceRow>(
        "saga.instances.insert-running",
        INSERT_SAGA_INSTANCE_SQL,
        [
          input.sagaType,
          input.aggregateType,
          input.aggregateId,
          input.status,
          input.idempotencyKey,
          input.correlationId,
          input.context
        ],
        executor
      );

      return mapSagaInstanceRow(result.rows[0]);
    } catch (error) {
      throw translateSagaStorageError(error);
    }
  }

  async findByTypeAndIdempotencyKeyForUpdate(
    sagaType: string,
    idempotencyKey: string,
    executor: DatabaseExecutor
  ): Promise<SagaInstanceRecord | null> {
    const result = await this.databaseService.query<SagaInstanceRow>(
      "saga.instances.find-by-type-and-idempotency-key-for-update",
      SELECT_SAGA_INSTANCE_BY_TYPE_AND_IDEMPOTENCY_KEY_SQL,
      [sagaType, idempotencyKey],
      executor
    );

    return result.rowCount === 0 ? null : mapSagaInstanceRow(result.rows[0]);
  }

  async findTenantOnboardingBySlugForUpdate(
    tenantSlug: string,
    idempotencyKey: string,
    executor: DatabaseExecutor
  ): Promise<SagaInstanceRecord | null> {
    const result = await this.databaseService.query<SagaInstanceRow>(
      "saga.instances.find-tenant-onboarding-by-slug-for-update",
      SELECT_TENANT_ONBOARDING_BY_SLUG_FOR_UPDATE_SQL,
      [tenantSlug, idempotencyKey],
      executor
    );

    return result.rowCount === 0 ? null : mapSagaInstanceRow(result.rows[0]);
  }

  async findTenantOnboardingByOwnerEmailForUpdate(
    ownerEmail: string,
    idempotencyKey: string,
    executor: DatabaseExecutor
  ): Promise<SagaInstanceRecord | null> {
    const result = await this.databaseService.query<SagaInstanceRow>(
      "saga.instances.find-tenant-onboarding-by-owner-email-for-update",
      SELECT_TENANT_ONBOARDING_BY_OWNER_EMAIL_FOR_UPDATE_SQL,
      [ownerEmail, idempotencyKey],
      executor
    );

    return result.rowCount === 0 ? null : mapSagaInstanceRow(result.rows[0]);
  }

  async markCompleted(
    sagaId: string,
    status: string,
    resultPayload: Record<string, unknown>,
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "saga.instances.mark-completed",
      UPDATE_SAGA_INSTANCE_COMPLETED_SQL,
      [sagaId, status, resultPayload],
      executor
    );
  }

  async markFailed(
    sagaId: string,
    status: string,
    errorMessage: string,
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "saga.instances.mark-failed",
      UPDATE_SAGA_INSTANCE_FAILED_SQL,
      [sagaId, status, errorMessage],
      executor
    );
  }
}
