import { AuthService } from "../src/modules/auth/auth.service";

describe("AuthService", () => {
  it("rejects login when user does not exist", async () => {
    const service = new AuthService(
      createUnitOfWorkMock(),
      createDatabaseServiceMock(),
      createUsersRepositoryMock({
        findByEmail: jest.fn().mockResolvedValue(null)
      }),
      createCredentialsRepositoryMock(),
      createTenantMembershipsRepositoryMock(),
      createRefreshSessionsRepositoryMock(),
      createIdempotencyRepositoryMock(),
      createOutboxRepositoryMock()
    );

    await expect(
      service.login(
        {
          email: "missing@cloudtenants.test",
          password: "CloudTenants1!",
          tenant_slug: "acme"
        },
        { ipAddress: null, userAgent: null }
      )
    ).rejects.toThrow("Invalid credentials.");
  });

  it("returns access and refresh tokens for valid login", async () => {
    const usersRepository = createUsersRepositoryMock({
      findByEmail: jest.fn().mockResolvedValue({
        id: "user-1",
        email: "owner@acme.test",
        fullName: "Owner User",
        status: "ACTIVE"
      })
    });
    const refreshSessionsRepository = createRefreshSessionsRepositoryMock();
    const databaseService = createDatabaseServiceMock({
      query: jest.fn(async (name: string) => {
        if (name === "auth.credentials.find-by-user-id") {
          return {
            rowCount: 1,
            rows: [
              {
                user_id: "user-1",
                password_hash: "$argon2id$v=19$m=65536,t=3,p=4$Grzlt+NoDpbYB/zPG7bQgg$tSw4Nc9K1hOYP/m4Nu1JhmIr/bzIRUOc7AnyonTCP7o",
                password_algorithm: "argon2id",
                password_version: 1
              }
            ]
          };
        }
        if (name === "auth.tenant-workspaces.find-by-slug") {
          return {
            rowCount: 1,
            rows: [
              {
                id: "tenant-1",
                slug: "acme",
                name: "Acme",
                status: "ACTIVE",
                created_at: new Date(),
                updated_at: new Date()
              }
            ]
          };
        }
        if (name === "auth.users.update-last-login") {
          return { rowCount: 1, rows: [] };
        }
        throw new Error(`unexpected query name: ${name}`);
      })
    });
    const service = new AuthService(
      createUnitOfWorkMock(),
      databaseService,
      usersRepository,
      createCredentialsRepositoryMock(),
      createTenantMembershipsRepositoryMock({
        findActiveMembership: jest.fn().mockResolvedValue({
          id: "membership-1",
          role: "OWNER",
          status: "ACTIVE"
        })
      }),
      refreshSessionsRepository,
      createIdempotencyRepositoryMock(),
      createOutboxRepositoryMock()
    );

    const result = await service.login(
      {
        email: "owner@acme.test",
        password: "CloudTenants123!",
        tenant_slug: "acme"
      },
      { ipAddress: "127.0.0.1", userAgent: "jest" }
    );

    expect(typeof result.access_token).toBe("string");
    expect(typeof result.refresh_token).toBe("string");
    expect(result.user.email).toBe("owner@acme.test");
    expect(result.tenant.slug).toBe("acme");
    expect(refreshSessionsRepository.createSession).toHaveBeenCalled();
  });

  it("rejects refresh when the session does not exist", async () => {
    const service = new AuthService(
      createUnitOfWorkMock(),
      createDatabaseServiceMock(),
      createUsersRepositoryMock(),
      createCredentialsRepositoryMock(),
      createTenantMembershipsRepositoryMock(),
      createRefreshSessionsRepositoryMock({
        findActiveByTokenHash: jest.fn().mockResolvedValue(null)
      }),
      createIdempotencyRepositoryMock(),
      createOutboxRepositoryMock()
    );

    await expect(
      service.refresh(
        {
          refresh_token: "r".repeat(48)
        },
        { ipAddress: null, userAgent: null }
      )
    ).rejects.toThrow("Refresh session is invalid or expired.");
  });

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

  it("returns the cached owner user response when the idempotent request already completed", async () => {
    const usersRepository = createUsersRepositoryMock();
    const credentialsRepository = createCredentialsRepositoryMock();
    const membershipsRepository = createTenantMembershipsRepositoryMock();
    const outboxRepository = createOutboxRepositoryMock();
    const service = new AuthService(
      createUnitOfWorkMock(),
      createDatabaseServiceMock(),
      usersRepository,
      credentialsRepository,
      membershipsRepository,
      createRefreshSessionsRepositoryMock(),
      createIdempotencyRepositoryMock({
        reserve: jest.fn().mockImplementation(async (operation: string, key: string, requestHash: string) => ({
          operation,
          key,
          requestHash,
          responsePayload: {
            userId: "cached-user-1",
            status: "ACTIVE"
          },
          status: "COMPLETED",
          expiresAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date()
        }))
      }),
      outboxRepository
    );

    const result = await service.createOwnerUser({
      tenantId: "tenant-1",
      email: "owner@acme.test",
      password: "CloudTenants123!",
      fullName: "Owner User",
      idempotencyKey: "owner-user-002"
    });

    expect(result).toEqual({
      userId: "cached-user-1",
      status: "ACTIVE"
    });
    expect(usersRepository.createUser).not.toHaveBeenCalled();
    expect(credentialsRepository.createCredential).not.toHaveBeenCalled();
    expect(membershipsRepository.createOwnerMembership).not.toHaveBeenCalled();
    expect(outboxRepository.appendAuthEvent).not.toHaveBeenCalled();
    expect(outboxRepository.enqueue).not.toHaveBeenCalled();
  });

  it("rejects reused idempotency keys with a different request hash", async () => {
    const service = new AuthService(
      createUnitOfWorkMock(),
      createDatabaseServiceMock(),
      createUsersRepositoryMock(),
      createCredentialsRepositoryMock(),
      createTenantMembershipsRepositoryMock(),
      createRefreshSessionsRepositoryMock(),
      createIdempotencyRepositoryMock({
        reserve: jest.fn().mockResolvedValue({
          operation: "auth.create-owner-user",
          key: "owner-user-003",
          requestHash: "different-request-hash",
          responsePayload: null,
          status: "PENDING",
          expiresAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date()
        })
      }),
      createOutboxRepositoryMock()
    );

    await expect(
      service.createOwnerUser({
        tenantId: "tenant-1",
        email: "owner@acme.test",
        password: "CloudTenants123!",
        fullName: "Owner User",
        idempotencyKey: "owner-user-003"
      })
    ).rejects.toThrow("idempotency key was reused with a different request");
  });
});

function createUnitOfWorkMock() {
  return {
    runInTransaction: jest.fn(async (_name: string, callback: (client: object) => Promise<unknown>) => callback({}))
  } as any;
}

function createDatabaseServiceMock(overrides: Record<string, unknown> = {}) {
  return {
    query: jest.fn().mockResolvedValue({
      rowCount: 0,
      rows: []
    }),
    getPool: jest.fn(),
    ...overrides
  } as any;
}

function createUsersRepositoryMock(overrides: Record<string, unknown> = {}) {
  return {
    createUser: jest.fn(),
    findByEmail: jest.fn(),
    ...overrides
  } as any;
}

function createCredentialsRepositoryMock() {
  return {
    createCredential: jest.fn().mockResolvedValue(undefined)
  } as any;
}

function createTenantMembershipsRepositoryMock(overrides: Record<string, unknown> = {}) {
  return {
    createOwnerMembership: jest.fn().mockResolvedValue({
      id: "membership-1",
      userId: "user-1",
      tenantId: "tenant-1",
      role: "OWNER",
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date()
    }),
    findActiveMembership: jest.fn(),
    ...overrides
  } as any;
}

function createRefreshSessionsRepositoryMock(overrides: Record<string, unknown> = {}) {
  return {
    createSession: jest.fn().mockResolvedValue(undefined),
    findActiveByTokenHash: jest.fn(),
    ...overrides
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

function createOutboxRepositoryMock() {
  return {
    appendAuthEvent: jest.fn().mockResolvedValue(undefined),
    enqueue: jest.fn().mockResolvedValue(undefined)
  } as any;
}
