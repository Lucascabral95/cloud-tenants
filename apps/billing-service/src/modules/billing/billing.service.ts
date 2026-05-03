import { Injectable } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { UnitOfWork } from "../../infrastructure/database/unit-of-work";
import {
  IdempotencyConflictError,
  PlanNotFoundError,
  SubscriptionNotFoundError
} from "./infrastructure/postgres/billing.errors";
import { IdempotencyRepository } from "./infrastructure/postgres/idempotency.repository";
import { InvoicesRepository } from "./infrastructure/postgres/invoices.repository";
import { OutboxRepository } from "./infrastructure/postgres/outbox.repository";
import { PaymentsRepository } from "./infrastructure/postgres/payments.repository";
import { PlansRepository } from "./infrastructure/postgres/plans.repository";
import { SubscriptionsRepository } from "./infrastructure/postgres/subscriptions.repository";

export type CreateTrialSubscriptionCommand = {
  tenantId: string;
  planCode: string;
  idempotencyKey: string;
};

export type UpdateSubscriptionPlanCommand = {
  tenantId: string;
  newPlanCode: string;
  changedBy: string;
  idempotencyKey: string;
};

@Injectable()
export class BillingService {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly plansRepository: PlansRepository,
    private readonly subscriptionsRepository: SubscriptionsRepository,
    private readonly invoicesRepository: InvoicesRepository,
    private readonly paymentsRepository: PaymentsRepository,
    private readonly idempotencyRepository: IdempotencyRepository,
    private readonly outboxRepository: OutboxRepository
  ) {}

  async createTrialSubscription(command: CreateTrialSubscriptionCommand) {
    if (!command.tenantId || !command.planCode || !command.idempotencyKey) {
      throw new Error("invalid trial subscription command");
    }

    const normalizedPlanCode = command.planCode.trim().toUpperCase();
    const requestHash = createRequestHash({
      tenantId: command.tenantId,
      planCode: normalizedPlanCode
    });
    const operation = "billing.create-trial-subscription";

    return this.unitOfWork.runInTransaction("billing.create-trial-subscription", async (client) => {
      const idempotencyRecord = await this.idempotencyRepository.reserve(
        operation,
        command.idempotencyKey,
        requestHash,
        expiresInHours(24),
        client
      );

      if (!idempotencyRecord) {
        throw new Error("failed to reserve idempotency key");
      }

      if (idempotencyRecord.requestHash !== requestHash) {
        throw new IdempotencyConflictError("idempotency key was reused with a different request");
      }

      if (idempotencyRecord.status === "COMPLETED") {
        return idempotencyRecord.responsePayload as {
          subscriptionId: string;
          status: string;
        };
      }

      const plan = await this.plansRepository.findActiveByCode(normalizedPlanCode, client);
      if (!plan) {
        throw new PlanNotFoundError(`plan '${normalizedPlanCode}' was not found`);
      }

      const existingSubscription = await this.subscriptionsRepository.findCurrentByTenantId(
        command.tenantId,
        client
      );

      if (existingSubscription && existingSubscription.planCode === normalizedPlanCode) {
        const cachedResponse = {
          subscriptionId: existingSubscription.id,
          status: existingSubscription.status
        };
        await this.idempotencyRepository.markCompleted(operation, command.idempotencyKey, cachedResponse, client);
        return cachedResponse;
      }

      const subscription = await this.subscriptionsRepository.createSubscription(
        {
          tenantId: command.tenantId,
          planCode: normalizedPlanCode,
          status: "ACTIVE",
          billingCycle: "MONTHLY",
          currentPeriodEnd: endOfCurrentMonth()
        },
        client
      );

      const response = {
        subscriptionId: subscription.id,
        status: subscription.status
      };

      await this.outboxRepository.appendBillingEvent(
        {
          tenantId: command.tenantId,
          type: "SUBSCRIPTION_CREATED",
          payload: {
            subscription_id: subscription.id,
            plan_code: normalizedPlanCode
          },
          correlationId: command.idempotencyKey,
          traceId: null
        },
        client
      );

      await this.outboxRepository.enqueue(
        {
          aggregateType: "SUBSCRIPTION",
          aggregateId: subscription.id,
          eventType: "SubscriptionCreated",
          schemaVersion: 1,
          payload: {
            subscription_id: subscription.id,
            tenant_id: command.tenantId,
            plan_code: normalizedPlanCode
          }
        },
        client
      );

      await this.idempotencyRepository.markCompleted(operation, command.idempotencyKey, response, client);
      return response;
    });
  }

  async updateSubscriptionPlan(command: UpdateSubscriptionPlanCommand) {
    if (!command.tenantId || !command.newPlanCode || !command.changedBy || !command.idempotencyKey) {
      throw new Error("invalid subscription plan command");
    }

    const normalizedPlanCode = command.newPlanCode.trim().toUpperCase();
    const requestHash = createRequestHash({
      tenantId: command.tenantId,
      planCode: normalizedPlanCode,
      changedBy: command.changedBy
    });
    const operation = "billing.update-subscription-plan";

    return this.unitOfWork.runInTransaction("billing.update-subscription-plan", async (client) => {
      const idempotencyRecord = await this.idempotencyRepository.reserve(
        operation,
        command.idempotencyKey,
        requestHash,
        expiresInHours(24),
        client
      );

      if (!idempotencyRecord) {
        throw new Error("failed to reserve idempotency key");
      }

      if (idempotencyRecord.requestHash !== requestHash) {
        throw new IdempotencyConflictError("idempotency key was reused with a different request");
      }

      if (idempotencyRecord.status === "COMPLETED") {
        return idempotencyRecord.responsePayload as {
          subscriptionId: string;
          oldPlanCode: string;
          newPlanCode: string;
          status: string;
        };
      }

      const plan = await this.plansRepository.findActiveByCode(normalizedPlanCode, client);
      if (!plan) {
        throw new PlanNotFoundError(`plan '${normalizedPlanCode}' was not found`);
      }

      const subscription = await this.subscriptionsRepository.findCurrentByTenantId(command.tenantId, client);
      if (!subscription) {
        throw new SubscriptionNotFoundError("no active subscription was found for the tenant");
      }

      const invoice = await this.invoicesRepository.createInvoice(
        {
          tenantId: command.tenantId,
          subscriptionId: subscription.id,
          number: createInvoiceNumber(),
          currency: "USD",
          status: "PAID",
          amountCents: 2_900,
          subtotalCents: 2_900,
          taxCents: 0,
          totalCents: 2_900,
          dueAt: new Date(),
          paidAt: new Date()
        },
        client
      );

      const payment = await this.paymentsRepository.createPayment(
        {
          tenantId: command.tenantId,
          invoiceId: invoice.id,
          provider: "SIMULATED",
          amountCents: invoice.totalCents,
          currency: invoice.currency,
          status: "SUCCEEDED",
          capturedAt: new Date()
        },
        client
      );

      await this.paymentsRepository.recordPaymentAttempt(
        {
          paymentId: payment.id,
          attemptNumber: 1,
          status: "SUCCEEDED",
          failureCode: null,
          failureMessage: null,
          providerResponse: {
            provider: payment.provider,
            result: "APPROVED"
          },
          processedAt: new Date()
        },
        client
      );

      const updatedSubscription = await this.subscriptionsRepository.updatePlan(
        {
          subscriptionId: subscription.id,
          newPlanCode: normalizedPlanCode,
          status: "ACTIVE",
          currentPeriodEnd: endOfCurrentMonth()
        },
        client
      );

      await this.subscriptionsRepository.recordPlanHistory(
        {
          tenantId: command.tenantId,
          subscriptionId: subscription.id,
          oldPlanCode: subscription.planCode,
          newPlanCode: normalizedPlanCode,
          changeReason: "MANUAL_UPGRADE",
          changedBy: command.changedBy,
          correlationId: command.idempotencyKey
        },
        client
      );

      const response = {
        subscriptionId: updatedSubscription.id,
        oldPlanCode: subscription.planCode,
        newPlanCode: normalizedPlanCode,
        status: updatedSubscription.status
      };

      await this.outboxRepository.appendBillingEvent(
        {
          tenantId: command.tenantId,
          type: "PLAN_CHANGED",
          payload: {
            subscription_id: updatedSubscription.id,
            old_plan_code: subscription.planCode,
            new_plan_code: normalizedPlanCode,
            invoice_id: invoice.id,
            payment_id: payment.id
          },
          correlationId: command.idempotencyKey,
          traceId: null
        },
        client
      );

      await this.outboxRepository.enqueue(
        {
          aggregateType: "SUBSCRIPTION",
          aggregateId: updatedSubscription.id,
          eventType: "PlanChanged",
          schemaVersion: 1,
          payload: {
            tenant_id: command.tenantId,
            subscription_id: updatedSubscription.id,
            old_plan: subscription.planCode,
            new_plan: normalizedPlanCode,
            changed_by: command.changedBy
          }
        },
        client
      );

      await this.idempotencyRepository.markCompleted(operation, command.idempotencyKey, response, client);
      return response;
    });
  }
}

function createRequestHash(payload: Record<string, string>): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function createInvoiceNumber(): string {
  return `INV-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

function endOfCurrentMonth(): Date {
  const date = new Date();
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0, 23, 59, 59, 999));
}

function expiresInHours(hours: number): Date {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}
