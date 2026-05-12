import {
  ActiveSubscriptionConflictError
} from "../src/modules/billing/infrastructure/postgres/billing.errors";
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

  it("creates a free base subscription before Stripe checkout when the tenant has none", async () => {
    process.env.STRIPE_PRO_PRICE_ID = "price_pro";
    process.env.STRIPE_SUCCESS_URL = "http://localhost:3000/billing?checkout=success";
    process.env.STRIPE_CANCEL_URL = "http://localhost:3000/billing?checkout=cancel";

    const plansRepository = createPlansRepositoryMock();
    plansRepository.findActiveByCode.mockImplementation(async (planCode: string) => {
      if (planCode === "PRO") {
        return createPlan({
          id: "plan-pro",
          code: "PRO",
          name: "Pro",
          monthlyAmountCents: 2000,
          maxProjects: 30,
          maxUsers: 10,
          monthlyRequests: 50000
        });
      }

      return createPlan({
        id: "plan-free",
        code: "FREE",
        name: "Free",
        monthlyAmountCents: 0,
        maxProjects: 3,
        maxUsers: 3,
        monthlyRequests: 1000
      });
    });
    const subscriptionsRepository = createSubscriptionsRepositoryMock();
    subscriptionsRepository.findCurrentByTenantId.mockResolvedValue(null);
    subscriptionsRepository.createSubscription.mockResolvedValue(createSubscription());
    subscriptionsRepository.attachStripeCheckout = jest.fn().mockResolvedValue({});
    const outboxRepository = createOutboxRepositoryMock();
    const stripeClient = createStripeClientMock();
    stripeClient.createCheckoutSession.mockResolvedValue({
      id: "cs_test_456",
      url: "https://checkout.stripe.com/cs_test_456",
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
      outboxRepository,
      createWebhookEventsRepositoryMock(),
      stripeClient
    );

    await expect(
      service.createCheckoutSession({
        tenantId: "tenant-1",
        targetPlanCode: "PRO",
        changedBy: "user-1",
        customerEmail: "owner@example.com",
        idempotencyKey: "checkout-003"
      })
    ).resolves.toEqual({
      checkoutUrl: "https://checkout.stripe.com/cs_test_456",
      checkoutSessionId: "cs_test_456",
      targetPlanCode: "PRO",
      status: "CHECKOUT_REQUIRED"
    });

    expect(subscriptionsRepository.createSubscription).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: "tenant-1",
        planCode: "FREE",
        status: "ACTIVE",
        billingCycle: "MONTHLY"
      }),
      expect.anything()
    );
    expect(outboxRepository.appendBillingEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "SUBSCRIPTION_CREATED",
        payload: {
          subscription_id: "subscription-1",
          plan_code: "FREE"
        }
      }),
      expect.anything()
    );
    expect(outboxRepository.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "SubscriptionCreated",
        payload: expect.objectContaining({
          subscription_id: "subscription-1",
          tenant_id: "tenant-1",
          plan_code: "FREE"
        })
      }),
      expect.anything()
    );
    expect(stripeClient.createCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({
        priceId: "price_pro",
        stripeCustomerId: null,
        targetPlanCode: "PRO"
      })
    );
  });

  it("reuses the current subscription if a concurrent free subscription is created first", async () => {
    process.env.STRIPE_PRO_PRICE_ID = "price_pro";
    process.env.STRIPE_SUCCESS_URL = "http://localhost:3000/billing?checkout=success";
    process.env.STRIPE_CANCEL_URL = "http://localhost:3000/billing?checkout=cancel";

    const plansRepository = createPlansRepositoryMock();
    plansRepository.findActiveByCode.mockImplementation(async (planCode: string) => {
      if (planCode === "PRO") {
        return createPlan({
          id: "plan-pro",
          code: "PRO",
          name: "Pro",
          monthlyAmountCents: 2000,
          maxProjects: 30,
          maxUsers: 10,
          monthlyRequests: 50000
        });
      }

      return createPlan({
        id: "plan-free",
        code: "FREE",
        name: "Free",
        monthlyAmountCents: 0,
        maxProjects: 3,
        maxUsers: 3,
        monthlyRequests: 1000
      });
    });
    const subscriptionsRepository = createSubscriptionsRepositoryMock();
    subscriptionsRepository.findCurrentByTenantId
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(createSubscription());
    subscriptionsRepository.createSubscription.mockRejectedValue(
      new ActiveSubscriptionConflictError("tenant already has an active subscription")
    );
    subscriptionsRepository.attachStripeCheckout = jest.fn().mockResolvedValue({});
    const outboxRepository = createOutboxRepositoryMock();
    const stripeClient = createStripeClientMock();
    stripeClient.createCheckoutSession.mockResolvedValue({
      id: "cs_test_789",
      url: "https://checkout.stripe.com/cs_test_789",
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
      outboxRepository,
      createWebhookEventsRepositoryMock(),
      stripeClient
    );

    await expect(
      service.createCheckoutSession({
        tenantId: "tenant-1",
        targetPlanCode: "PRO",
        changedBy: "user-1",
        customerEmail: "owner@example.com",
        idempotencyKey: "checkout-004"
      })
    ).resolves.toEqual({
      checkoutUrl: "https://checkout.stripe.com/cs_test_789",
      checkoutSessionId: "cs_test_789",
      targetPlanCode: "PRO",
      status: "CHECKOUT_REQUIRED"
    });

    expect(outboxRepository.appendBillingEvent).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "SUBSCRIPTION_CREATED" }),
      expect.anything()
    );
    expect(stripeClient.createCheckoutSession).toHaveBeenCalled();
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

function createPlan({
  id,
  code,
  name,
  monthlyAmountCents,
  maxProjects,
  maxUsers,
  monthlyRequests
}: {
  id: string;
  code: "FREE" | "PRO" | "ENTERPRISE";
  name: string;
  monthlyAmountCents: number;
  maxProjects: number;
  maxUsers: number;
  monthlyRequests: number;
}) {
  return {
    id,
    code,
    name,
    description: null,
    isActive: true,
    isCustomizable: false,
    maxProjects,
    maxUsers,
    monthlyRequests,
    monthlyAmountCents,
    currency: "USD",
    createdAt: new Date(),
    updatedAt: new Date()
  };
}

function createSubscription() {
  return {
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
  };
}

function createPlansRepositoryMock() {
  return {
    findActiveByCode: jest.fn().mockResolvedValue(
      createPlan({
        id: "plan-1",
        code: "FREE",
        name: "Free",
        monthlyAmountCents: 0,
        maxProjects: 3,
        maxUsers: 3,
        monthlyRequests: 1000
      })
    )
  } as any;
}

function createSubscriptionsRepositoryMock() {
  return {
    findCurrentByTenantId: jest.fn().mockResolvedValue(null),
    createSubscription: jest.fn().mockResolvedValue(createSubscription())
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
