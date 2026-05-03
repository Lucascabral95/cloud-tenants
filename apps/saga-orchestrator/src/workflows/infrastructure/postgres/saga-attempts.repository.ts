import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../infrastructure/database/database.types";
import { INSERT_SAGA_STEP_ATTEMPT_SQL } from "./saga.queries";

@Injectable()
export class SagaAttemptsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async recordAttempt(
    input: {
      sagaStepId: string;
      attemptNumber: number;
      requestPayload: Record<string, unknown>;
      responsePayload: Record<string, unknown> | null;
      errorMessage: string | null;
    },
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "saga.attempts.insert",
      INSERT_SAGA_STEP_ATTEMPT_SQL,
      [
        input.sagaStepId,
        input.attemptNumber,
        input.requestPayload,
        input.responsePayload,
        input.errorMessage
      ],
      executor
    );
  }
}
