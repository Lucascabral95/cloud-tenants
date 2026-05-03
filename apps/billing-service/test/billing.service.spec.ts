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
      createOutboxRepositoryMock()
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
      outboxRepository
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
