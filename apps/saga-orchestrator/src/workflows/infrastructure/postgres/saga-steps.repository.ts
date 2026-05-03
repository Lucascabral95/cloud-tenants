import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../infrastructure/database/database.types";
import { mapSagaStepRow, SagaStepRecord, SagaStepRow } from "./saga.mapper";
import {
  INSERT_SAGA_STEP_SQL,
  UPDATE_SAGA_STEP_COMPLETED_SQL,
  UPDATE_SAGA_STEP_FAILED_SQL,
  UPDATE_SAGA_STEP_RUNNING_SQL
} from "./saga.queries";

@Injectable()
export class SagaStepsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async createStep(
    input: {
      sagaInstanceId: string;
      name: string;
      sequenceNo: number;
      status: string;
      attempts: number;
      requestPayload: Record<string, unknown>;
    },
    executor: DatabaseExecutor
  ): Promise<SagaStepRecord> {
    const result = await this.databaseService.query<SagaStepRow>(
      "saga.steps.insert",
      INSERT_SAGA_STEP_SQL,
      [
        input.sagaInstanceId,
        input.name,
        input.sequenceNo,
        input.status,
        input.attempts,
        input.requestPayload
      ],
      executor
    );

    return mapSagaStepRow(result.rows[0]);
  }

  async markRunning(stepId: string, executor: DatabaseExecutor): Promise<SagaStepRecord> {
    const result = await this.databaseService.query<SagaStepRow>(
      "saga.steps.mark-running",
      UPDATE_SAGA_STEP_RUNNING_SQL,
      [stepId],
      executor
    );

    return mapSagaStepRow(result.rows[0]);
  }

  async markCompleted(
    stepId: string,
    responsePayload: Record<string, unknown>,
    executor: DatabaseExecutor
  ): Promise<SagaStepRecord> {
    const result = await this.databaseService.query<SagaStepRow>(
      "saga.steps.mark-completed",
      UPDATE_SAGA_STEP_COMPLETED_SQL,
      [stepId, responsePayload],
      executor
    );

    return mapSagaStepRow(result.rows[0]);
  }

  async markFailed(stepId: string, errorMessage: string, executor: DatabaseExecutor): Promise<SagaStepRecord> {
    const result = await this.databaseService.query<SagaStepRow>(
      "saga.steps.mark-failed",
      UPDATE_SAGA_STEP_FAILED_SQL,
      [stepId, errorMessage],
      executor
    );

    return mapSagaStepRow(result.rows[0]);
  }
}
