import { TenantOnboardingWorkflow } from "../src/workflows/tenant-onboarding.workflow";
import { OwnerCredentialsMismatchError, TenantSlugAlreadyExistsError } from "../src/workflows/tenant-onboarding.errors";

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

  it("returns cached response when idempotent onboarding request was already completed", async () => {
    const sagaInstancesRepository = createSagaInstancesRepositoryMock();
    const sagaStepsRepository = createSagaStepsRepositoryMock();
    const sagaEventsRepository = createSagaEventsRepositoryMock();
    const workflow = new TenantOnboardingWorkflow(
      createUnitOfWorkMock(),
      sagaInstancesRepository,
      sagaStepsRepository,
      sagaEventsRepository,
      createIdempotencyRepositoryMock({
        reserve: jest.fn().mockImplementation(async (operation: string, key: string, requestHash: string) => ({
          operation,
          key,
          requestHash,
          responsePayload: {
            sagaId: "cached-saga-1",
            status: "RUNNING",
            steps: [
              { name: "CREATE_TENANT", status: "PENDING", attempts: 0 },
              { name: "CREATE_OWNER_USER", status: "PENDING", attempts: 0 },
              { name: "CREATE_SUBSCRIPTION", status: "PENDING", attempts: 0 },
              { name: "INITIALIZE_USAGE_QUOTA", status: "PENDING", attempts: 0 },
              { name: "ACTIVATE_TENANT", status: "PENDING", attempts: 0 },
              { name: "PUBLISH_ONBOARDING_COMPLETED", status: "PENDING", attempts: 0 }
            ]
          },
          status: "COMPLETED",
          expiresAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date()
        }))
      })
    );

    const result = await workflow.start({
      companyName: "Acme",
      tenantSlug: "acme",
      ownerEmail: "owner@example.com",
      ownerPassword: "strong-password",
      ownerFullName: "Owner User",
      initialPlanCode: "FREE",
      idempotencyKey: "register-company-002"
    });

    expect(result).toEqual({
      sagaId: "cached-saga-1",
      status: "RUNNING",
      steps: [
        { name: "CREATE_TENANT", status: "PENDING", attempts: 0 },
        { name: "CREATE_OWNER_USER", status: "PENDING", attempts: 0 },
        { name: "CREATE_SUBSCRIPTION", status: "PENDING", attempts: 0 },
        { name: "INITIALIZE_USAGE_QUOTA", status: "PENDING", attempts: 0 },
        { name: "ACTIVATE_TENANT", status: "PENDING", attempts: 0 },
        { name: "PUBLISH_ONBOARDING_COMPLETED", status: "PENDING", attempts: 0 }
      ]
    });
    expect(sagaInstancesRepository.createRunningInstance).not.toHaveBeenCalled();
    expect(sagaStepsRepository.createStep).not.toHaveBeenCalled();
    expect(sagaEventsRepository.appendEvent).not.toHaveBeenCalled();
  });

  it("rejects reused idempotency keys with a different request hash", async () => {
    const workflow = new TenantOnboardingWorkflow(
      createUnitOfWorkMock(),
      createSagaInstancesRepositoryMock(),
      createSagaStepsRepositoryMock(),
      createSagaEventsRepositoryMock(),
      createIdempotencyRepositoryMock({
        reserve: jest.fn().mockResolvedValue({
          operation: "saga.start-tenant-onboarding",
          key: "register-company-003",
          requestHash: "different-request-hash",
          responsePayload: null,
          status: "PENDING",
          expiresAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date()
        })
      })
    );

    await expect(
      workflow.start({
        companyName: "Acme",
        tenantSlug: "acme",
        ownerEmail: "owner@example.com",
        ownerPassword: "strong-password",
        ownerFullName: "Owner User",
        initialPlanCode: "FREE",
        idempotencyKey: "register-company-003"
      })
    ).rejects.toThrow("idempotency key was reused with a different request");
  });

  it("rejects onboarding when the tenant slug is already being onboarded", async () => {
    const sagaInstancesRepository = createSagaInstancesRepositoryMock({
      findTenantOnboardingBySlugForUpdate: jest.fn().mockResolvedValue(createSagaInstanceRecord({
        context: {
          tenant_slug: "acme",
          owner_email: "existing@example.com"
        }
      }))
    });
    const workflow = new TenantOnboardingWorkflow(
      createUnitOfWorkMock(),
      sagaInstancesRepository,
      createSagaStepsRepositoryMock(),
      createSagaEventsRepositoryMock(),
      createIdempotencyRepositoryMock()
    );

    await expect(
      workflow.start({
        companyName: "Acme",
        tenantSlug: "acme",
        ownerEmail: "owner@example.com",
        ownerPassword: "strong-password",
        ownerFullName: "Owner User",
        initialPlanCode: "FREE",
        idempotencyKey: "register-company-004"
      })
    ).rejects.toBeInstanceOf(TenantSlugAlreadyExistsError);
    expect(sagaInstancesRepository.createRunningInstance).not.toHaveBeenCalled();
  });

  it("rejects onboarding when the owner email is already being onboarded with different credentials", async () => {
    const sagaInstancesRepository = createSagaInstancesRepositoryMock({
      findTenantOnboardingByOwnerEmailForUpdate: jest.fn().mockResolvedValue(createSagaInstanceRecord({
        context: {
          tenant_slug: "existing",
          owner_email: "owner@example.com",
          owner_password_ciphertext: "invalid-ciphertext"
        }
      }))
    });
    const workflow = new TenantOnboardingWorkflow(
      createUnitOfWorkMock(),
      sagaInstancesRepository,
      createSagaStepsRepositoryMock(),
      createSagaEventsRepositoryMock(),
      createIdempotencyRepositoryMock()
    );

    await expect(
      workflow.start({
        companyName: "Acme",
        tenantSlug: "acme",
        ownerEmail: "owner@example.com",
        ownerPassword: "strong-password",
        ownerFullName: "Owner User",
        initialPlanCode: "FREE",
        idempotencyKey: "register-company-005"
      })
    ).rejects.toBeInstanceOf(OwnerCredentialsMismatchError);
    expect(sagaInstancesRepository.createRunningInstance).not.toHaveBeenCalled();
  });
});

function createUnitOfWorkMock() {
  return {
    runInTransaction: jest.fn(async (_name: string, callback: (client: object) => Promise<unknown>) => callback({}))
  } as any;
}

function createSagaInstancesRepositoryMock(overrides: Record<string, unknown> = {}) {
  return {
    createRunningInstance: jest.fn().mockResolvedValue(createSagaInstanceRecord()),
    findTenantOnboardingBySlugForUpdate: jest.fn().mockResolvedValue(null),
    findTenantOnboardingByOwnerEmailForUpdate: jest.fn().mockResolvedValue(null),
    ...overrides
  } as any;
}

function createSagaInstanceRecord(overrides: Record<string, unknown> = {}) {
  return {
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
    updatedAt: new Date(),
    ...overrides
  };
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

function createIdempotencyRepositoryMock(overrides: Record<string, unknown> = {}) {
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
    markCompleted: jest.fn().mockResolvedValue(undefined),
    ...overrides
  } as any;
}
