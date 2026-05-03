import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../infrastructure/database/database.types";
import { INSERT_OUTBOX_EVENT_SQL } from "./saga.queries";

@Injectable()
export class OutboxRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async enqueue(
    input: {
      aggregateType: string;
      aggregateId: string;
      eventType: string;
      schemaVersion: number;
      payload: Record<string, unknown>;
    },
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "saga.outbox.insert",
      INSERT_OUTBOX_EVENT_SQL,
      [input.aggregateType, input.aggregateId, input.eventType, input.schemaVersion, input.payload],
      executor
    );
  }
}
