import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import { BillingWebhookEvent, mapWebhookEventRow, WebhookEventRow } from "./billing.mapper";
import {
  INSERT_WEBHOOK_EVENT_SQL,
  SELECT_WEBHOOK_EVENT_BY_PROVIDER_AND_EXTERNAL_ID_SQL,
  UPDATE_WEBHOOK_EVENT_STATUS_SQL
} from "./billing.queries";
import { translateBillingStorageError } from "./billing.errors";

@Injectable()
export class WebhookEventsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findByProviderAndExternalId(
    provider: string,
    externalId: string,
    executor?: DatabaseExecutor
  ): Promise<BillingWebhookEvent | null> {
    const result = await this.databaseService.query<WebhookEventRow>(
      "billing.webhooks.find-by-provider-and-external-id",
      SELECT_WEBHOOK_EVENT_BY_PROVIDER_AND_EXTERNAL_ID_SQL,
      [provider, externalId],
      executor
    );

    return result.rowCount === 0 ? null : mapWebhookEventRow(result.rows[0]);
  }

  async createWebhookEvent(
    input: {
      provider: string;
      externalId: string;
      eventType: string;
      payload: Record<string, unknown>;
      signature: string | null;
      status: string;
      processedAt: Date | null;
    },
    executor: DatabaseExecutor
  ): Promise<BillingWebhookEvent> {
    try {
      const result = await this.databaseService.query<WebhookEventRow>(
        "billing.webhooks.insert",
        INSERT_WEBHOOK_EVENT_SQL,
        [
          input.provider,
          input.externalId,
          input.eventType,
          input.payload,
          input.signature,
          input.status,
          input.processedAt
        ],
        executor
      );

      return mapWebhookEventRow(result.rows[0]);
    } catch (error) {
      throw translateBillingStorageError(error);
    }
  }

  async markStatus(
    input: {
      provider: string;
      externalId: string;
      status: string;
      processedAt: Date | null;
    },
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "billing.webhooks.mark-status",
      UPDATE_WEBHOOK_EVENT_STATUS_SQL,
      [input.provider, input.externalId, input.status, input.processedAt],
      executor
    );
  }
}
