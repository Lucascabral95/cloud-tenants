import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../infrastructure/database/database.types";
import { INSERT_SAGA_COMPENSATION_SQL } from "./saga.queries";

@Injectable()
export class SagaCompensationsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async createCompensation(
    input: {
      sagaInstanceId: string;
      stepName: string;
      status: string;
      attempts: number;
      payload: Record<string, unknown>;
    },
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "saga.compensations.insert",
      INSERT_SAGA_COMPENSATION_SQL,
      [input.sagaInstanceId, input.stepName, input.status, input.attempts, input.payload],
      executor
    );
  }
}
