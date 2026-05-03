import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../infrastructure/database/database.types";
import { INSERT_SAGA_TIMEOUT_SQL } from "./saga.queries";

@Injectable()
export class SagaTimeoutsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async scheduleTimeout(
    input: {
      sagaInstanceId: string;
      stepName: string | null;
      executeAfter: Date;
      status: string;
    },
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "saga.timeouts.insert",
      INSERT_SAGA_TIMEOUT_SQL,
      [input.sagaInstanceId, input.stepName, input.executeAfter, input.status],
      executor
    );
  }
}
