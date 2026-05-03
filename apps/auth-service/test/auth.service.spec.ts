import { AuthService } from "../src/modules/auth/auth.service";

describe("AuthService", () => {
  it("rejects empty owner user commands", async () => {
    const service = new AuthService(
      createUnitOfWorkMock(),
      createDatabaseServiceMock(),
      createUsersRepositoryMock(),
      createCredentialsRepositoryMock(),
      createTenantMembershipsRepositoryMock(),
      createRefreshSessionsRepositoryMock(),
      createIdempotencyRepositoryMock(),
      createOutboxRepositoryMock()
    );

    await expect(
      service.createOwnerUser({
        tenantId: "",
        email: "",
        password: "",
        fullName: "",
        idempotencyKey: ""
      })
    ).rejects.toThrow("invalid owner user command");
  });

  it("persists owner user creation in a single transaction", async () => {
    const unitOfWork = createUnitOfWorkMock();
    const usersRepository = createUsersRepositoryMock({
      createUser: jest.fn().mockResolvedValue({
        id: "user-1",
        email: "owner@acme.test",
        fullName: "Owner User",
        status: "ACTIVE",
        createdAt: new Date(),
        updatedAt: new Date()
      })
    });
    const credentialsRepository = createCredentialsRepositoryMock();
    const membershipsRepository = createTenantMembershipsRepositoryMock();
    const idempotencyRepository = createIdempotencyRepositoryMock();
    const outboxRepository = createOutboxRepositoryMock();
    const service = new AuthService(
      unitOfWork,
      createDatabaseServiceMock(),
      usersRepository,
      credentialsRepository,
      membershipsRepository,
      createRefreshSessionsRepositoryMock(),
      idempotencyRepository,
      outboxRepository
    );

    const result = await service.createOwnerUser({
      tenantId: "tenant-1",
      email: "owner@acme.test",
      password: "CloudTenants123",
      fullName: "Owner User",
      idempotencyKey: "owner-user-001"
    });

    expect(result).toEqual({
      userId: "user-1",
      status: "ACTIVE"
    });
    expect(unitOfWork.runInTransaction).toHaveBeenCalled();
    expect(credentialsRepository.createCredential).toHaveBeenCalled();
    expect(membershipsRepository.createOwnerMembership).toHaveBeenCalled();
    expect(outboxRepository.enqueue).toHaveBeenCalled();
    expect(idempotencyRepository.markCompleted).toHaveBeenCalled();
  });
});

function createUnitOfWorkMock() {
  return {
    runInTransaction: jest.fn(async (_name: string, callback: (client: object) => Promise<unknown>) => callback({}))
  } as any;
}

function createDatabaseServiceMock() {
  return {
    query: jest.fn(),
    getPool: jest.fn()
  } as any;
}

function createUsersRepositoryMock(overrides: Record<string, unknown> = {}) {
  return {
    createUser: jest.fn(),
    ...overrides
  } as any;
}

function createCredentialsRepositoryMock() {
  return {
    createCredential: jest.fn().mockResolvedValue(undefined)
  } as any;
}

function createTenantMembershipsRepositoryMock() {
  return {
    createOwnerMembership: jest.fn().mockResolvedValue({
      id: "membership-1",
      userId: "user-1",
      tenantId: "tenant-1",
      role: "OWNER",
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date()
    })
  } as any;
}

function createRefreshSessionsRepositoryMock() {
  return {
    createSession: jest.fn(),
    findActiveByTokenHash: jest.fn()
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
    appendAuthEvent: jest.fn().mockResolvedValue(undefined),
    enqueue: jest.fn().mockResolvedValue(undefined)
  } as any;
}
