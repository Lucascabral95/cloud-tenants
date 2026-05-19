import { Injectable } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { UnitOfWork } from "../../infrastructure/database/unit-of-work";
import { DatabaseExecutor } from "../../infrastructure/database/database.types";
import {
  ActiveSubscriptionConflictError,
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
import { WebhookEventsRepository } from "./infrastructure/postgres/webhook-events.repository";
import {
  StripeCheckoutSession,
  StripeClient,
  StripeInvoice,
  StripeSubscription
} from "./stripe/stripe-client";
import type {
  BillingInvoice,
  BillingPlan,
  BillingPlanFeature,
  BillingPlanLimit,
  BillingSubscription
} from "./infrastructure/postgres/billing.mapper";

export {
  IdempotencyConflictError,
  PlanNotFoundError,
  SubscriptionNotFoundError
} from "./infrastructure/postgres/billing.errors";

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

export type CreateCheckoutSessionCommand = {
  tenantId: string;
  targetPlanCode: string;
  changedBy: string;
  customerEmail: string | null;
  idempotencyKey: string;
};

export type CreatePortalSessionCommand = {
  tenantId: string;
  idempotencyKey: string;
};

export type HandleStripeWebhookCommand = {
  rawBody: Buffer;
  signature: string;
};

export type BillingPlanView = BillingPlan & {
  limits: BillingPlanLimit[];
  features: BillingPlanFeature[];
};

export type BillingSummaryView = {
  tenantId: string;
  subscription: BillingSubscription | null;
  currentPlan: BillingPlanView | null;
  latestInvoices: BillingInvoice[];
};

export type UpdateSubscriptionPlanResult = {
  subscriptionId: string;
  oldPlanCode: string;
  newPlanCode: string;
  status: string;
  invoiceId: string | null;
  billedAmountCents: number;
};

export type CheckoutSessionResult = {
  checkoutUrl: string;
  checkoutSessionId: string;
  targetPlanCode: string;
  status: "CHECKOUT_REQUIRED";
};

export type PortalSessionResult = {
  portalUrl: string;
};

export type StripeWebhookResult = {
  received: true;
  duplicate: boolean;
  planChanged: boolean;
  tenantId: string | null;
  planCode: string | null;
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
    private readonly outboxRepository: OutboxRepository,
    private readonly webhookEventsRepository: WebhookEventsRepository,
    private readonly stripeClient: StripeClient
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
          billingCycle: billingCycleForPlan(plan),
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

  async listPlans(): Promise<BillingPlanView[]> {
    const plans = await this.plansRepository.listActive();
    return Promise.all(plans.map((plan) => this.attachPlanDetails(plan)));
  }

  async getSummary(tenantId: string): Promise<BillingSummaryView> {
    if (!tenantId) {
      throw new Error("tenant_id is required");
    }

    const subscription = await this.subscriptionsRepository.findCurrentByTenantId(tenantId);
    const latestInvoices = await this.invoicesRepository.listRecentByTenantId(tenantId, 8);

    if (!subscription) {
      return {
        tenantId,
        subscription: null,
        currentPlan: null,
        latestInvoices
      };
    }

    const plan = await this.plansRepository.findActiveByCode(subscription.planCode);
    if (!plan) {
      throw new PlanNotFoundError(`plan '${subscription.planCode}' was not found`);
    }

    return {
      tenantId,
      subscription,
      currentPlan: await this.attachPlanDetails(plan),
      latestInvoices
    };
  }

  async cancelCurrentSubscription(tenantId: string) {
    if (!tenantId) {
      throw new Error("tenant_id is required");
    }

    return this.unitOfWork.runInTransaction("billing.cancel-current-subscription", async (client) => {
      const subscription = await this.subscriptionsRepository.findCurrentByTenantId(tenantId, client);
      if (!subscription) {
        return {
          tenantId,
          subscriptionId: null,
          status: "NO_ACTIVE_SUBSCRIPTION"
        };
      }

      await this.subscriptionsRepository.updateFromStripe(
        {
          subscriptionId: subscription.id,
          planCode: subscription.planCode,
          status: "CANCELLED",
          billingCycle: subscription.billingCycle,
          currentPeriodStart: subscription.currentPeriodStart,
          currentPeriodEnd: subscription.currentPeriodEnd,
          cancelledAt: new Date(),
          cancellationReason: "TENANT_ONBOARDING_COMPENSATION",
          stripeCustomerId: subscription.stripeCustomerId,
          stripeSubscriptionId: subscription.stripeSubscriptionId,
          stripePriceId: subscription.stripePriceId,
          stripeCheckoutSessionId: subscription.stripeCheckoutSessionId
        },
        client
      );

      return {
        tenantId,
        subscriptionId: subscription.id,
        status: "CANCELLED"
      };
    });
  }

  async listInvoices(tenantId: string, pageSize: number): Promise<BillingInvoice[]> {
    if (!tenantId) {
      throw new Error("tenant_id is required");
    }
    return this.invoicesRepository.listRecentByTenantId(tenantId, pageSize);
  }

  async createCheckoutSession(command: CreateCheckoutSessionCommand): Promise<CheckoutSessionResult> {
    if (!command.tenantId || !command.targetPlanCode || !command.changedBy || !command.idempotencyKey) {
      throw new Error("invalid checkout session command");
    }

    const normalizedPlanCode = command.targetPlanCode.trim().toUpperCase();
    if (normalizedPlanCode === "FREE") {
      throw new Error("free plan does not require checkout");
    }

    const requestHash = createRequestHash({
      tenantId: command.tenantId,
      planCode: normalizedPlanCode,
      changedBy: command.changedBy
    });
    const operation = "billing.create-checkout-session";

    return this.unitOfWork.runInTransaction(operation, async (client) => {
      const idempotencyRecord = await this.idempotencyRepository.reserve(
        operation,
        command.idempotencyKey,
        requestHash,
        expiresInHours(2),
        client
      );

      if (!idempotencyRecord) {
        throw new Error("failed to reserve idempotency key");
      }

      if (idempotencyRecord.requestHash !== requestHash) {
        throw new IdempotencyConflictError("idempotency key was reused with a different request");
      }

      if (idempotencyRecord.status === "COMPLETED") {
        return idempotencyRecord.responsePayload as CheckoutSessionResult;
      }

      const plan = await this.plansRepository.findActiveByCode(normalizedPlanCode, client);
      if (!plan) {
        throw new PlanNotFoundError(`plan '${normalizedPlanCode}' was not found`);
      }
      if (plan.monthlyAmountCents <= 0) {
        throw new Error(`plan '${normalizedPlanCode}' is not a paid self-service plan`);
      }

      const subscription = await this.findOrCreateCheckoutBaseSubscription(
        command.tenantId,
        command.idempotencyKey,
        client
      );
      if (subscription.planCode === normalizedPlanCode && subscription.stripeSubscriptionId) {
        throw new Error(`tenant is already subscribed to plan '${normalizedPlanCode}'`);
      }

      const priceId = priceIdForPlan(normalizedPlanCode);
      const checkoutSession = await this.stripeClient.createCheckoutSession({
        priceId,
        tenantId: command.tenantId,
        targetPlanCode: normalizedPlanCode,
        changedBy: command.changedBy,
        customerEmail: command.customerEmail,
        stripeCustomerId: subscription.stripeCustomerId,
        successUrl: requiredEnv("STRIPE_SUCCESS_URL"),
        cancelUrl: requiredEnv("STRIPE_CANCEL_URL"),
        idempotencyKey: command.idempotencyKey
      });

      if (!checkoutSession.url) {
        throw new Error("Stripe did not return a checkout URL");
      }

      await this.subscriptionsRepository.attachStripeCheckout(
        {
          subscriptionId: subscription.id,
          stripeCustomerId: checkoutSession.customer,
          stripeSubscriptionId: checkoutSession.subscription,
          stripePriceId: priceId,
          stripeCheckoutSessionId: checkoutSession.id
        },
        client
      );

      const response: CheckoutSessionResult = {
        checkoutUrl: checkoutSession.url,
        checkoutSessionId: checkoutSession.id,
        targetPlanCode: normalizedPlanCode,
        status: "CHECKOUT_REQUIRED"
      };

      await this.outboxRepository.appendBillingEvent(
        {
          tenantId: command.tenantId,
          type: "CHECKOUT_SESSION_CREATED",
          payload: {
            subscription_id: subscription.id,
            target_plan_code: normalizedPlanCode,
            stripe_checkout_session_id: checkoutSession.id
          },
          correlationId: command.idempotencyKey,
          traceId: null
        },
        client
      );

      await this.idempotencyRepository.markCompleted(operation, command.idempotencyKey, response, client);
      return response;
    });
  }

  async createPortalSession(command: CreatePortalSessionCommand): Promise<PortalSessionResult> {
    if (!command.tenantId || !command.idempotencyKey) {
      throw new Error("invalid portal session command");
    }

    const subscription = await this.subscriptionsRepository.findCurrentByTenantId(command.tenantId);
    if (!subscription?.stripeCustomerId) {
      throw new Error("tenant does not have a Stripe customer yet");
    }

    const portalSession = await this.stripeClient.createPortalSession({
      stripeCustomerId: subscription.stripeCustomerId,
      returnUrl: requiredEnv("STRIPE_PORTAL_RETURN_URL"),
      idempotencyKey: command.idempotencyKey
    });

    return {
      portalUrl: portalSession.url
    };
  }

  async handleStripeWebhook(command: HandleStripeWebhookCommand): Promise<StripeWebhookResult> {
    if (!command.signature) {
      throw new Error("Stripe-Signature header is required");
    }

    const event = this.stripeClient.constructWebhookEvent(
      command.rawBody,
      command.signature,
      requiredEnv("STRIPE_WEBHOOK_SECRET")
    );

    return this.unitOfWork.runInTransaction("billing.stripe-webhook", async (client) => {
      const existing = await this.webhookEventsRepository.findByProviderAndExternalId("STRIPE", event.id, client);
      if (existing?.status === "PROCESSED") {
        return {
          received: true,
          duplicate: true,
          planChanged: false,
          tenantId: null,
          planCode: null
        };
      }

      if (!existing) {
        await this.webhookEventsRepository.createWebhookEvent(
          {
            provider: "STRIPE",
            externalId: event.id,
            eventType: event.type,
            payload: event as unknown as Record<string, unknown>,
            signature: command.signature,
            status: "RECEIVED",
            processedAt: null
          },
          client
        );
      }

      const result = await this.applyStripeEvent(event.type, event.data.object, event.id, client);

      await this.webhookEventsRepository.markStatus(
        {
          provider: "STRIPE",
          externalId: event.id,
          status: "PROCESSED",
          processedAt: new Date()
        },
        client
      );

      return {
        received: true,
        duplicate: false,
        planChanged: result.planChanged,
        tenantId: result.tenantId,
        planCode: result.planCode
      };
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
        return idempotencyRecord.responsePayload as UpdateSubscriptionPlanResult;
      }

      const plan = await this.plansRepository.findActiveByCode(normalizedPlanCode, client);
      if (!plan) {
        throw new PlanNotFoundError(`plan '${normalizedPlanCode}' was not found`);
      }

      const subscription = await this.subscriptionsRepository.findCurrentByTenantId(command.tenantId, client);
      if (!subscription) {
        throw new SubscriptionNotFoundError("no active subscription was found for the tenant");
      }

      if (subscription.planCode === normalizedPlanCode) {
        const response: UpdateSubscriptionPlanResult = {
          subscriptionId: subscription.id,
          oldPlanCode: subscription.planCode,
          newPlanCode: subscription.planCode,
          status: subscription.status,
          invoiceId: null,
          billedAmountCents: 0
        };
        await this.idempotencyRepository.markCompleted(operation, command.idempotencyKey, response, client);
        return response;
      }

      let invoiceId: string | null = null;
      let billedAmountCents = 0;
      let paymentId: string | null = null;

      if (plan.monthlyAmountCents > 0) {
        const invoice = await this.invoicesRepository.createInvoice(
          {
            tenantId: command.tenantId,
            subscriptionId: subscription.id,
            number: createInvoiceNumber(),
            currency: plan.currency,
            status: "PAID",
            amountCents: plan.monthlyAmountCents,
            subtotalCents: plan.monthlyAmountCents,
            taxCents: 0,
            totalCents: plan.monthlyAmountCents,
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

        invoiceId = invoice.id;
        paymentId = payment.id;
        billedAmountCents = invoice.totalCents;
      }

      const updatedSubscription = await this.subscriptionsRepository.updatePlan(
        {
          subscriptionId: subscription.id,
          newPlanCode: normalizedPlanCode,
          status: "ACTIVE",
          billingCycle: billingCycleForPlan(plan),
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

      const response: UpdateSubscriptionPlanResult = {
        subscriptionId: updatedSubscription.id,
        oldPlanCode: subscription.planCode,
        newPlanCode: normalizedPlanCode,
        status: updatedSubscription.status,
        invoiceId,
        billedAmountCents
      };

      await this.outboxRepository.appendBillingEvent(
        {
          tenantId: command.tenantId,
          type: "PLAN_CHANGED",
          payload: {
            subscription_id: updatedSubscription.id,
            old_plan_code: subscription.planCode,
            new_plan_code: normalizedPlanCode,
            invoice_id: invoiceId,
            payment_id: paymentId,
            billed_amount_cents: billedAmountCents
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

  private async applyStripeEvent(
    eventType: string,
    object: StripeCheckoutSession | StripeSubscription | StripeInvoice | Record<string, unknown>,
    correlationId: string,
    executor: DatabaseExecutor
  ): Promise<{ planChanged: boolean; tenantId: string | null; planCode: string | null }> {
    switch (eventType) {
      case "checkout.session.completed": {
        const session = object as StripeCheckoutSession;
        if (!session.subscription) {
          return { planChanged: false, tenantId: session.client_reference_id, planCode: metadataValue(session.metadata, "target_plan_code") };
        }

        const stripeSubscription = await this.stripeClient.retrieveSubscription(session.subscription);
        return this.applyStripeSubscription(stripeSubscription, session.id, correlationId, executor);
      }

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        return this.applyStripeSubscription(object as StripeSubscription, null, correlationId, executor);

      case "invoice.paid":
        return this.applyStripeInvoice(object as StripeInvoice, "PAID", correlationId, executor);

      case "invoice.payment_failed":
        return this.applyStripeInvoice(object as StripeInvoice, "PAYMENT_FAILED", correlationId, executor);

      default:
        return { planChanged: false, tenantId: null, planCode: null };
    }
  }

  private async applyStripeSubscription(
    stripeSubscription: StripeSubscription,
    stripeCheckoutSessionId: string | null,
    correlationId: string,
    executor: DatabaseExecutor
  ): Promise<{ planChanged: boolean; tenantId: string | null; planCode: string | null }> {
    const priceId = stripeSubscription.items?.data?.[0]?.price?.id ?? null;
    const metadata = stripeSubscription.metadata ?? {};
    const tenantId = metadataValue(metadata, "tenant_id");
    const targetPlanCode = planCodeForStripePriceId(priceId) ?? metadataValue(metadata, "target_plan_code");

    if (!targetPlanCode) {
      throw new Error(`could not map Stripe subscription '${stripeSubscription.id}' to a local plan`);
    }

    let subscription = await this.subscriptionsRepository.findByStripeSubscriptionId(
      stripeSubscription.id,
      executor
    );

    if (!subscription && tenantId) {
      subscription = await this.subscriptionsRepository.findCurrentByTenantId(tenantId, executor);
    }

    if (!subscription) {
      throw new SubscriptionNotFoundError(
        `no local subscription was found for Stripe subscription '${stripeSubscription.id}'`
      );
    }

    const plan = await this.plansRepository.findActiveByCode(targetPlanCode, executor);
    if (!plan) {
      throw new PlanNotFoundError(`plan '${targetPlanCode}' was not found`);
    }

    const oldPlanCode = subscription.planCode;
    const newStatus = mapStripeSubscriptionStatus(stripeSubscription.status);
    if (oldPlanCode !== targetPlanCode && !subscriptionStatusAllowsPlanActivation(newStatus)) {
      const updatedSubscription = await this.subscriptionsRepository.attachStripeCheckout(
        {
          subscriptionId: subscription.id,
          stripeCustomerId: stripeSubscription.customer,
          stripeSubscriptionId: stripeSubscription.id,
          stripePriceId: priceId,
          stripeCheckoutSessionId
        },
        executor
      );

      return { planChanged: false, tenantId: updatedSubscription.tenantId, planCode: updatedSubscription.planCode };
    }

    const updatedSubscription = await this.subscriptionsRepository.updateFromStripe(
      {
        subscriptionId: subscription.id,
        planCode: targetPlanCode,
        status: newStatus,
        billingCycle: billingCycleForPlan(plan),
        currentPeriodStart: unixSecondsToDate(stripeSubscription.current_period_start),
        currentPeriodEnd: unixSecondsToDate(stripeSubscription.current_period_end) ?? endOfCurrentMonth(),
        cancelledAt: unixSecondsToDate(stripeSubscription.canceled_at),
        cancellationReason: newStatus === "CANCELLED" ? "STRIPE_SUBSCRIPTION_DELETED" : subscription.cancellationReason,
        stripeCustomerId: stripeSubscription.customer,
        stripeSubscriptionId: stripeSubscription.id,
        stripePriceId: priceId,
        stripeCheckoutSessionId
      },
      executor
    );

    const planChanged = oldPlanCode !== targetPlanCode;
    if (!planChanged) {
      return { planChanged: false, tenantId: updatedSubscription.tenantId, planCode: updatedSubscription.planCode };
    }

    await this.subscriptionsRepository.recordPlanHistory(
      {
        tenantId: updatedSubscription.tenantId,
        subscriptionId: updatedSubscription.id,
        oldPlanCode,
        newPlanCode: targetPlanCode,
        changeReason: "STRIPE_SUBSCRIPTION_CONFIRMED",
        changedBy: metadataValue(metadata, "changed_by") ?? SYSTEM_ACTOR_ID,
        correlationId
      },
      executor
    );

    await this.outboxRepository.appendBillingEvent(
      {
        tenantId: updatedSubscription.tenantId,
        type: "PLAN_CHANGED",
        payload: {
          subscription_id: updatedSubscription.id,
          old_plan_code: oldPlanCode,
          new_plan_code: targetPlanCode,
          stripe_subscription_id: stripeSubscription.id,
          stripe_price_id: priceId
        },
        correlationId,
        traceId: null
      },
      executor
    );

    await this.outboxRepository.enqueue(
      {
        aggregateType: "SUBSCRIPTION",
        aggregateId: updatedSubscription.id,
        eventType: "PlanChanged",
        schemaVersion: 1,
        payload: {
          tenant_id: updatedSubscription.tenantId,
          subscription_id: updatedSubscription.id,
          old_plan: oldPlanCode,
          new_plan: targetPlanCode,
          changed_by: "stripe"
        }
      },
      executor
    );

    return { planChanged: true, tenantId: updatedSubscription.tenantId, planCode: targetPlanCode };
  }

  private async applyStripeInvoice(
    stripeInvoice: StripeInvoice,
    localInvoiceStatus: "PAID" | "PAYMENT_FAILED",
    correlationId: string,
    executor: DatabaseExecutor
  ): Promise<{ planChanged: boolean; tenantId: string | null; planCode: string | null }> {
    if (!stripeInvoice.subscription) {
      return { planChanged: false, tenantId: null, planCode: null };
    }

    const stripeSubscription = await this.stripeClient.retrieveSubscription(stripeInvoice.subscription);
    const subscriptionResult = await this.applyStripeSubscription(stripeSubscription, null, correlationId, executor);
    const subscription = await this.subscriptionsRepository.findByStripeSubscriptionId(
      stripeInvoice.subscription,
      executor
    );

    if (!subscription) {
      throw new SubscriptionNotFoundError(
        `no local subscription was found for Stripe invoice '${stripeInvoice.id}'`
      );
    }

    const invoice = await this.invoicesRepository.upsertProviderInvoice(
      {
        tenantId: subscription.tenantId,
        subscriptionId: subscription.id,
        number: stripeInvoice.number ?? stripeInvoice.id,
        currency: stripeInvoice.currency.toUpperCase(),
        status: localInvoiceStatus,
        amountCents: localInvoiceStatus === "PAID" ? stripeInvoice.amount_paid : stripeInvoice.amount_due,
        subtotalCents: stripeInvoice.subtotal,
        taxCents: stripeInvoice.tax ?? 0,
        totalCents: stripeInvoice.total,
        issuedAt: unixSecondsToDate(stripeInvoice.created) ?? new Date(),
        dueAt: unixSecondsToDate(stripeInvoice.due_date),
        paidAt: unixSecondsToDate(stripeInvoice.status_transitions?.paid_at ?? null),
        providerInvoiceId: stripeInvoice.id
      },
      executor
    );

    const payment = await this.paymentsRepository.upsertProviderPayment(
      {
        tenantId: subscription.tenantId,
        invoiceId: invoice.id,
        provider: "STRIPE",
        amountCents: invoice.totalCents,
        currency: invoice.currency,
        status: localInvoiceStatus === "PAID" ? "SUCCEEDED" : "FAILED",
        capturedAt: invoice.paidAt,
        providerPaymentId: stripeInvoice.payment_intent ?? stripeInvoice.id
      },
      executor
    );

    await this.paymentsRepository.recordPaymentAttempt(
      {
        paymentId: payment.id,
        attemptNumber: 1,
        status: payment.status,
        failureCode: null,
        failureMessage: localInvoiceStatus === "PAYMENT_FAILED" ? "Stripe invoice payment failed" : null,
        providerResponse: {
          provider: "STRIPE",
          invoice_id: stripeInvoice.id,
          payment_intent: stripeInvoice.payment_intent
        },
        processedAt: new Date()
      },
      executor
    );

    return subscriptionResult;
  }

  private async attachPlanDetails(plan: BillingPlan): Promise<BillingPlanView> {
    const [limits, features] = await Promise.all([
      this.plansRepository.listLimitsByPlanCode(plan.code),
      this.plansRepository.listFeaturesByPlanCode(plan.code)
    ]);

    return {
      ...plan,
      limits,
      features
    };
  }

  private async findOrCreateCheckoutBaseSubscription(
    tenantId: string,
    correlationId: string,
    executor: DatabaseExecutor
  ): Promise<BillingSubscription> {
    const existingSubscription = await this.subscriptionsRepository.findCurrentByTenantId(tenantId, executor);
    if (existingSubscription) {
      return existingSubscription;
    }

    const freePlan = await this.plansRepository.findActiveByCode("FREE", executor);
    if (!freePlan) {
      throw new PlanNotFoundError("plan 'FREE' was not found");
    }

    try {
      const subscription = await this.subscriptionsRepository.createSubscription(
        {
          tenantId,
          planCode: freePlan.code,
          status: "ACTIVE",
          billingCycle: billingCycleForPlan(freePlan),
          currentPeriodEnd: endOfCurrentMonth()
        },
        executor
      );

      await this.publishSubscriptionCreated(tenantId, subscription.id, freePlan.code, correlationId, executor);
      return subscription;
    } catch (error) {
      if (error instanceof ActiveSubscriptionConflictError) {
        const concurrentSubscription = await this.subscriptionsRepository.findCurrentByTenantId(tenantId, executor);
        if (concurrentSubscription) {
          return concurrentSubscription;
        }
      }

      throw error;
    }
  }

  private async publishSubscriptionCreated(
    tenantId: string,
    subscriptionId: string,
    planCode: string,
    correlationId: string,
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.outboxRepository.appendBillingEvent(
      {
        tenantId,
        type: "SUBSCRIPTION_CREATED",
        payload: {
          subscription_id: subscriptionId,
          plan_code: planCode
        },
        correlationId,
        traceId: null
      },
      executor
    );

    await this.outboxRepository.enqueue(
      {
        aggregateType: "SUBSCRIPTION",
        aggregateId: subscriptionId,
        eventType: "SubscriptionCreated",
        schemaVersion: 1,
        payload: {
          subscription_id: subscriptionId,
          tenant_id: tenantId,
          plan_code: planCode
        }
      },
      executor
    );
  }
}

function createRequestHash(payload: Record<string, string>): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function createInvoiceNumber(): string {
  return `INV-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

const SYSTEM_ACTOR_ID = "00000000-0000-0000-0000-000000000000";

function endOfCurrentMonth(): Date {
  const date = new Date();
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0, 23, 59, 59, 999));
}

function billingCycleForPlan(plan: BillingPlan): string {
  return plan.isCustomizable ? "CUSTOM" : "MONTHLY";
}

function expiresInHours(hours: number): Date {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

function priceIdForPlan(planCode: string): string {
  switch (planCode) {
    case "PRO":
      return requiredEnv("STRIPE_PRO_PRICE_ID");
    case "ENTERPRISE":
      return requiredEnv("STRIPE_ENTERPRISE_PRICE_ID");
    default:
      throw new Error(`plan '${planCode}' is not available for Stripe checkout`);
  }
}

function planCodeForStripePriceId(priceId: string | null): string | null {
  if (!priceId) {
    return null;
  }
  if (priceId === process.env.STRIPE_PRO_PRICE_ID) {
    return "PRO";
  }
  if (priceId === process.env.STRIPE_ENTERPRISE_PRICE_ID) {
    return "ENTERPRISE";
  }
  return null;
}

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

function metadataValue(metadata: Record<string, string> | null | undefined, key: string): string | null {
  const value = metadata?.[key]?.trim();
  return value ? value : null;
}

function unixSecondsToDate(seconds: number | null | undefined): Date | null {
  if (!seconds) {
    return null;
  }
  return new Date(seconds * 1000);
}

function mapStripeSubscriptionStatus(status: string): string {
  switch (status) {
    case "trialing":
      return "TRIALING";
    case "active":
      return "ACTIVE";
    case "past_due":
    case "unpaid":
      return "PAST_DUE";
    case "canceled":
      return "CANCELLED";
    default:
      return "SUSPENDED";
  }
}

function subscriptionStatusAllowsPlanActivation(status: string): boolean {
  return status === "ACTIVE" || status === "TRIALING";
}
