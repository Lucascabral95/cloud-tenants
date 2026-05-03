import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import { INSERT_OUTBOX_EVENT_SQL, INSERT_AUTH_EVENT_SQL } from "./auth.queries";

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
      "auth.outbox.insert",
      INSERT_OUTBOX_EVENT_SQL,
      [input.aggregateType, input.aggregateId, input.eventType, input.schemaVersion, input.payload],
      executor
    );
  }

  async appendAuthEvent(
    input: {
      tenantId: string;
      userId: string;
      eventType: string;
      payload: Record<string, unknown>;
      correlationId: string | null;
      traceId: string | null;
    },
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "auth.events.insert",
      INSERT_AUTH_EVENT_SQL,
      [input.tenantId, input.userId, input.eventType, input.payload, input.correlationId, input.traceId],
      executor
    );
  }
}
