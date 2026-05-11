import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import { BillingPayment, mapPaymentRow, PaymentRow } from "./billing.mapper";
import { INSERT_PAYMENT_ATTEMPT_SQL, INSERT_PAYMENT_SQL, UPSERT_PROVIDER_PAYMENT_SQL } from "./billing.queries";
import { translateBillingStorageError } from "./billing.errors";

@Injectable()
export class PaymentsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async createPayment(
    input: {
      tenantId: string;
      invoiceId: string;
      provider: string;
      amountCents: number;
      currency: string;
      status: string;
      capturedAt: Date | null;
    },
    executor: DatabaseExecutor
  ): Promise<BillingPayment> {
    try {
      const result = await this.databaseService.query<PaymentRow>(
        "billing.payments.insert",
        INSERT_PAYMENT_SQL,
        [
          input.tenantId,
          input.invoiceId,
          input.provider,
          input.amountCents,
          input.currency,
          input.status,
          input.capturedAt
        ],
        executor
      );

      return mapPaymentRow(result.rows[0]);
    } catch (error) {
      throw translateBillingStorageError(error);
    }
  }

  async recordPaymentAttempt(
    input: {
      paymentId: string;
      attemptNumber: number;
      status: string;
      failureCode: string | null;
      failureMessage: string | null;
      providerResponse: Record<string, unknown>;
      processedAt: Date | null;
    },
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "billing.payments.insert-attempt",
      INSERT_PAYMENT_ATTEMPT_SQL,
      [
        input.paymentId,
        input.attemptNumber,
        input.status,
        input.failureCode,
        input.failureMessage,
        input.providerResponse,
        input.processedAt
      ],
      executor
    );
  }

  async upsertProviderPayment(
    input: {
      tenantId: string;
      invoiceId: string;
      provider: string;
      amountCents: number;
      currency: string;
      status: string;
      capturedAt: Date | null;
      providerPaymentId: string;
    },
    executor: DatabaseExecutor
  ): Promise<BillingPayment> {
    const result = await this.databaseService.query<PaymentRow>(
      "billing.payments.upsert-provider-payment",
      UPSERT_PROVIDER_PAYMENT_SQL,
      [
        input.tenantId,
        input.invoiceId,
        input.provider,
        input.amountCents,
        input.currency,
        input.status,
        input.capturedAt,
        input.providerPaymentId
      ],
      executor
    );

    return mapPaymentRow(result.rows[0]);
  }
}
