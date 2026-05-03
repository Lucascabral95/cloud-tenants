import { TenantOnboardingWorkflow } from "../src/workflows/tenant-onboarding.workflow";

describe("TenantOnboardingWorkflow", () => {
  it("creates the expected onboarding step plan", () => {
    const workflow = new TenantOnboardingWorkflow(
      createUnitOfWorkMock(),
      createSagaInstancesRepositoryMock(),
      createSagaStepsRepositoryMock(),
      createSagaEventsRepositoryMock(),
      createIdempotencyRepositoryMock()
    );

    const steps = workflow.plan({
      companyName: "Acme",
      tenantSlug: "acme",
      ownerEmail: "owner@example.com",
      ownerPassword: "strong-password",
      ownerFullName: "Owner User",
      initialPlanCode: "FREE",
      idempotencyKey: "register-company-001"
    });

    expect(steps.map((item) => item.name)).toEqual([
      "CREATE_TENANT",
      "CREATE_OWNER_USER",
      "CREATE_SUBSCRIPTION",
      "INITIALIZE_USAGE_QUOTA",
      "ACTIVATE_TENANT",
      "PUBLISH_ONBOARDING_COMPLETED"
    ]);
  });

  it("persists a running saga and its steps", async () => {
    const workflow = new TenantOnboardingWorkflow(
      createUnitOfWorkMock(),
      createSagaInstancesRepositoryMock(),
      createSagaStepsRepositoryMock(),
      createSagaEventsRepositoryMock(),
      createIdempotencyRepositoryMock()
    );

    const result = await workflow.start({
      companyName: "Acme",
      tenantSlug: "acme",
      ownerEmail: "owner@example.com",
      ownerPassword: "strong-password",
      ownerFullName: "Owner User",
      initialPlanCode: "FREE",
      idempotencyKey: "register-company-001"
    });

    expect(result.sagaId).toBe("saga-1");
    expect(result.status).toBe("RUNNING");
    expect(result.steps).toHaveLength(6);
  });
});

function createUnitOfWorkMock() {
  return {
    runInTransaction: jest.fn(async (_name: string, callback: (client: object) => Promise<unknown>) => callback({}))
  } as any;
}

function createSagaInstancesRepositoryMock() {
  return {
    createRunningInstance: jest.fn().mockResolvedValue({
      id: "saga-1",
      sagaType: "TENANT_ONBOARDING",
      aggregateType: "TENANT",
      aggregateId: null,
      status: "RUNNING",
      idempotencyKey: "register-company-001",
      correlationId: "register-company-001",
      context: {},
      resultPayload: null,
      errorMessage: null,
      startedAt: new Date(),
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    })
  } as any;
}

function createSagaStepsRepositoryMock() {
  return {
    createStep: jest.fn().mockResolvedValue({
      id: "step-1",
      sagaInstanceId: "saga-1",
      name: "CREATE_TENANT",
      sequenceNo: 1,
      status: "PENDING",
      attempts: 0,
      requestPayload: {},
      responsePayload: null,
      errorMessage: null,
      startedAt: null,
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    })
  } as any;
}

function createSagaEventsRepositoryMock() {
  return {
    appendEvent: jest.fn().mockResolvedValue(undefined)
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
