import { BillingService } from "../src/modules/billing/billing.service";

describe("BillingService", () => {
  it("rejects invalid trial subscription commands", async () => {
    const service = new BillingService(
      createUnitOfWorkMock(),
      createPlansRepositoryMock(),
      createSubscriptionsRepositoryMock(),
      createInvoicesRepositoryMock(),
      createPaymentsRepositoryMock(),
      createIdempotencyRepositoryMock(),
      createOutboxRepositoryMock(),
      createWebhookEventsRepositoryMock(),
      createStripeClientMock()
    );

    await expect(
      service.createTrialSubscription({
        tenantId: "",
        planCode: "",
        idempotencyKey: ""
      })
    ).rejects.toThrow("invalid trial subscription command");
  });

  it("creates a trial subscription transactionally", async () => {
    const unitOfWork = createUnitOfWorkMock();
    const plansRepository = createPlansRepositoryMock();
    const subscriptionsRepository = createSubscriptionsRepositoryMock();
    const idempotencyRepository = createIdempotencyRepositoryMock();
    const outboxRepository = createOutboxRepositoryMock();
    const service = new BillingService(
      unitOfWork,
      plansRepository,
      subscriptionsRepository,
      createInvoicesRepositoryMock(),
      createPaymentsRepositoryMock(),
      idempotencyRepository,
      outboxRepository,
      createWebhookEventsRepositoryMock(),
      createStripeClientMock()
    );

    const result = await service.createTrialSubscription({
      tenantId: "tenant-1",
      planCode: "FREE",
      idempotencyKey: "subscription-001"
    });

    expect(result).toEqual({
      subscriptionId: "subscription-1",
      status: "ACTIVE"
    });
    expect(unitOfWork.runInTransaction).toHaveBeenCalled();
    expect(subscriptionsRepository.createSubscription).toHaveBeenCalled();
    expect(outboxRepository.enqueue).toHaveBeenCalled();
  });

  it("creates a Stripe checkout session for a paid plan", async () => {
    process.env.STRIPE_PRO_PRICE_ID = "price_pro";
    process.env.STRIPE_SUCCESS_URL = "http://localhost:3000/billing?checkout=success";
    process.env.STRIPE_CANCEL_URL = "http://localhost:3000/billing?checkout=cancel";

    const plansRepository = createPlansRepositoryMock();
    plansRepository.findActiveByCode.mockResolvedValue({
      id: "plan-pro",
      code: "PRO",
      name: "Pro",
      description: null,
      isActive: true,
      isCustomizable: false,
      maxProjects: 30,
      maxUsers: 10,
      monthlyRequests: 50000,
      monthlyAmountCents: 2000,
      currency: "USD",
      createdAt: new Date(),
      updatedAt: new Date()
    });
    const subscriptionsRepository = createSubscriptionsRepositoryMock();
    subscriptionsRepository.findCurrentByTenantId.mockResolvedValue({
      id: "subscription-1",
      tenantId: "tenant-1",
      planCode: "FREE",
      status: "ACTIVE",
      billingCycle: "MONTHLY",
      startsAt: new Date(),
      trialEndsAt: null,
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(),
      cancelledAt: null,
      cancellationReason: null,
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      stripePriceId: null,
      stripeCheckoutSessionId: null,
      createdAt: new Date(),
      updatedAt: new Date()
    });
    subscriptionsRepository.attachStripeCheckout = jest.fn().mockResolvedValue({});
    const stripeClient = createStripeClientMock();
    stripeClient.createCheckoutSession.mockResolvedValue({
      id: "cs_test_123",
      url: "https://checkout.stripe.com/cs_test_123",
      customer: null,
      subscription: null
    });

    const service = new BillingService(
      createUnitOfWorkMock(),
      plansRepository,
      subscriptionsRepository,
      createInvoicesRepositoryMock(),
      createPaymentsRepositoryMock(),
      createIdempotencyRepositoryMock(),
      createOutboxRepositoryMock(),
      createWebhookEventsRepositoryMock(),
      stripeClient
    );

    await expect(
      service.createCheckoutSession({
        tenantId: "tenant-1",
        targetPlanCode: "PRO",
        changedBy: "user-1",
        customerEmail: "owner@example.com",
        idempotencyKey: "checkout-001"
      })
    ).resolves.toEqual({
      checkoutUrl: "https://checkout.stripe.com/cs_test_123",
      checkoutSessionId: "cs_test_123",
      targetPlanCode: "PRO",
      status: "CHECKOUT_REQUIRED"
    });
    expect(stripeClient.createCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({
        priceId: "price_pro",
        targetPlanCode: "PRO"
      })
    );
  });

  it("rejects free plan checkout", async () => {
    const service = new BillingService(
      createUnitOfWorkMock(),
      createPlansRepositoryMock(),
      createSubscriptionsRepositoryMock(),
      createInvoicesRepositoryMock(),
      createPaymentsRepositoryMock(),
      createIdempotencyRepositoryMock(),
      createOutboxRepositoryMock(),
      createWebhookEventsRepositoryMock(),
      createStripeClientMock()
    );

    await expect(
      service.createCheckoutSession({
        tenantId: "tenant-1",
        targetPlanCode: "FREE",
        changedBy: "user-1",
        customerEmail: "owner@example.com",
        idempotencyKey: "checkout-002"
      })
    ).rejects.toThrow("free plan does not require checkout");
  });
});

function createUnitOfWorkMock() {
  return {
    runInTransaction: jest.fn(async (_name: string, callback: (client: object) => Promise<unknown>) => callback({}))
  } as any;
}

function createPlansRepositoryMock() {
  return {
    findActiveByCode: jest.fn().mockResolvedValue({
      id: "plan-1",
      code: "FREE",
      name: "Free",
      description: null,
      isActive: true,
      isCustomizable: false,
      maxProjects: 3,
      maxUsers: 3,
      monthlyRequests: 1000,
      monthlyAmountCents: 0,
      currency: "USD",
      createdAt: new Date(),
      updatedAt: new Date()
    })
  } as any;
}

function createSubscriptionsRepositoryMock() {
  return {
    findCurrentByTenantId: jest.fn().mockResolvedValue(null),
    createSubscription: jest.fn().mockResolvedValue({
      id: "subscription-1",
      tenantId: "tenant-1",
      planCode: "FREE",
      status: "ACTIVE",
      billingCycle: "MONTHLY",
      startsAt: new Date(),
      trialEndsAt: null,
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(),
      cancelledAt: null,
      cancellationReason: null,
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      stripePriceId: null,
      stripeCheckoutSessionId: null,
      createdAt: new Date(),
      updatedAt: new Date()
    })
  } as any;
}

function createInvoicesRepositoryMock() {
  return {
    createInvoice: jest.fn()
  } as any;
}

function createPaymentsRepositoryMock() {
  return {
    createPayment: jest.fn(),
    recordPaymentAttempt: jest.fn()
  } as any;
}

function createIdempotencyRepositoryMock() {
  return {
    reserve: jest.fn().mockImplementation(async (operation: string, key: string, requestHash: string) => ({
      operation,
      key,
      requestHash,
      responsePayload: null,
      status: "PENDING",
      expiresAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date()
    })),
    markCompleted: jest.fn().mockResolvedValue(undefined)
  } as any;
}

function createOutboxRepositoryMock() {
  return {
    appendBillingEvent: jest.fn().mockResolvedValue(undefined),
    enqueue: jest.fn().mockResolvedValue(undefined)
  } as any;
}

function createWebhookEventsRepositoryMock() {
  return {
    findByProviderAndExternalId: jest.fn(),
    createWebhookEvent: jest.fn(),
    markStatus: jest.fn()
  } as any;
}

function createStripeClientMock() {
  return {
    createCheckoutSession: jest.fn(),
    createPortalSession: jest.fn(),
    constructWebhookEvent: jest.fn(),
    retrieveSubscription: jest.fn()
  } as any;
}
