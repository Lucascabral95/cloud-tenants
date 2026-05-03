import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../infrastructure/database/database.types";
import { INSERT_SAGA_EVENT_SQL } from "./saga.queries";

@Injectable()
export class SagaEventsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async appendEvent(
    input: {
      sagaInstanceId: string;
      eventType: string;
      payload: Record<string, unknown>;
    },
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "saga.events.insert",
      INSERT_SAGA_EVENT_SQL,
      [input.sagaInstanceId, input.eventType, input.payload],
      executor
    );
  }
}
