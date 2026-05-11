import { Module } from "@nestjs/common";
import { BillingGrpcController } from "../../grpc/billing.grpc.controller";
import { BillingHttpController } from "./billing.http.controller";
import { IdempotencyRepository } from "./infrastructure/postgres/idempotency.repository";
import { InvoicesRepository } from "./infrastructure/postgres/invoices.repository";
import { OutboxRepository } from "./infrastructure/postgres/outbox.repository";
import { PaymentsRepository } from "./infrastructure/postgres/payments.repository";
import { PlansRepository } from "./infrastructure/postgres/plans.repository";
import { SubscriptionsRepository } from "./infrastructure/postgres/subscriptions.repository";
import { WebhookEventsRepository } from "./infrastructure/postgres/webhook-events.repository";
import { StripeClient } from "./stripe/stripe-client";
import { BillingService } from "./billing.service";

@Module({
  controllers: [BillingGrpcController, BillingHttpController],
  providers: [
    BillingService,
    PlansRepository,
    SubscriptionsRepository,
    InvoicesRepository,
    PaymentsRepository,
    WebhookEventsRepository,
    IdempotencyRepository,
    OutboxRepository,
    StripeClient
  ],
  exports: [BillingService]
})
export class BillingModule {}
