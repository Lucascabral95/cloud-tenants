import { Injectable } from "@nestjs/common";
import * as argon2 from "argon2";
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { UnitOfWork } from "../../infrastructure/database/unit-of-work";
import { TenantRole } from "../../common/enums/tenant-role.enum";
import { DatabaseService } from "../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../infrastructure/database/database.types";
import {
  IdempotencyConflictError,
  IdempotencyOperationInProgressError
} from "./infrastructure/postgres/auth.errors";
import { CredentialsRepository } from "./infrastructure/postgres/credentials.repository";
import { IdempotencyRepository } from "./infrastructure/postgres/idempotency.repository";
import { OutboxRepository } from "./infrastructure/postgres/outbox.repository";
import { RefreshSessionsRepository } from "./infrastructure/postgres/refresh-sessions.repository";
import { TenantMembershipsRepository } from "./infrastructure/postgres/tenant-memberships.repository";
import { UsersRepository } from "./infrastructure/postgres/users.repository";

export type TokenIdentity = {
  userId: string;
  tenantId: string;
  roles: TenantRole[];
};

export type CreateOwnerUserCommand = {
  tenantId: string;
  email: string;
  password: string;
  fullName: string;
  idempotencyKey: string;
};

export type CreateOwnerUserResult = {
  userId: string;
  status: string;
};

export class AuthHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "AuthHttpError";
  }
}

export class AuthUnauthorizedError extends AuthHttpError {
  constructor(message = "Invalid credentials.") {
    super(401, "UNAUTHORIZED", message);
    this.name = "AuthUnauthorizedError";
  }
}

const registerCompanySchema = z.object({
  company_name: z.string().trim().min(2),
  tenant_slug: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
  owner_email: z.string().trim().email(),
  owner_password: z
    .string()
    .min(8)
    .regex(/[a-z]/)
    .regex(/[A-Z]/)
    .regex(/\d/)
    .regex(/[^\w\s]/),
  owner_full_name: z.string().trim().min(2),
  initial_plan_code: z.enum(["FREE", "PRO", "ENTERPRISE"]).default("FREE")
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  tenant_slug: z.string().trim().min(2)
});

const refreshSchema = z.object({
  refresh_token: z.string().min(32)
});

const logoutSchema = z.object({
  refresh_token: z.string().min(32).optional()
});

const onboardingOwnerSchema = z.object({
  tenant_id: z.string().uuid(),
  tenant_slug: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
  company_name: z.string().trim().min(2),
  owner_email: z.string().trim().email(),
  owner_password: z.string().min(8),
  owner_full_name: z.string().trim().min(2),
  idempotency_key: z.string().min(8)
});

const compensateOnboardingOwnerSchema = z.object({
  tenant_id: z.string().uuid()
});

@Injectable()
export class AuthService {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly databaseService: DatabaseService,
    private readonly usersRepository: UsersRepository,
    private readonly credentialsRepository: CredentialsRepository,
    private readonly tenantMembershipsRepository: TenantMembershipsRepository,
    private readonly refreshSessionsRepository: RefreshSessionsRepository,
    private readonly idempotencyRepository: IdempotencyRepository,
    private readonly outboxRepository: OutboxRepository
  ) {}

  validateToken(accessToken: string): TokenIdentity {
    const payload = verifyAccessToken(accessToken);
    return {
      userId: payload.user_id,
      tenantId: payload.tenant_id,
      roles: payload.roles as TenantRole[]
    };
  }

  async registerCompany(input: unknown, idempotencyKey: string | undefined) {
    const payload = parseOrThrow(registerCompanySchema, input);
    const normalizedEmail = payload.owner_email.toLowerCase();
    const normalizedSlug = payload.tenant_slug.toLowerCase();
    const passwordHash = await argon2.hash(payload.owner_password);

    return this.unitOfWork.runInTransaction("auth.register-company", async (client) => {
      const tenant = await this.insertTenantWorkspace(
        {
          slug: normalizedSlug,
          name: payload.company_name,
          status: "ACTIVE"
        },
        client
      );
      const existingUser = await this.usersRepository.findByEmail(normalizedEmail, client);
      const user =
        existingUser ??
        (await this.usersRepository.createUser(
          {
            email: normalizedEmail,
            fullName: payload.owner_full_name,
            status: "ACTIVE"
          },
          client
        ));

      if (!existingUser) {
        await this.credentialsRepository.createCredential(
          {
            userId: user.id,
            passwordHash,
            passwordAlgorithm: "argon2id",
            passwordVersion: 1
          },
          client
        );
      } else {
        const credential = await this.findCredentialByUserId(user.id);
        if (!credential || !(await argon2.verify(credential.password_hash, payload.owner_password))) {
          throw new AuthHttpError(
            409,
            "OWNER_CREDENTIALS_MISMATCH",
            "The owner email already exists with different credentials."
          );
        }
      }
      await this.tenantMembershipsRepository.createOwnerMembership(
        {
          userId: user.id,
          tenantId: tenant.id,
          role: TenantRole.Owner,
          metadata: {
            source: "register-company",
            initial_plan_code: payload.initial_plan_code,
            idempotency_key: idempotencyKey ?? null
          }
        },
        client
      );

      return {
        saga_id: randomUUID(),
        status: "COMPLETED"
      };
    });
  }

  async createOnboardingOwner(input: unknown) {
    const payload = parseOrThrow(onboardingOwnerSchema, input);
    const normalizedEmail = payload.owner_email.toLowerCase();
    const normalizedSlug = payload.tenant_slug.toLowerCase();
    const passwordHash = await argon2.hash(payload.owner_password);

    return this.unitOfWork.runInTransaction("auth.create-onboarding-owner", async (client) => {
      await this.databaseService.query(
        "auth.tenant-workspaces.upsert-onboarding",
        `
          INSERT INTO tenant_workspaces (id, slug, name, status)
          VALUES ($1::uuid, $2, $3, 'ONBOARDING')
          ON CONFLICT (id)
          DO UPDATE SET
            slug = EXCLUDED.slug,
            name = EXCLUDED.name,
            updated_at = now()
        `,
        [payload.tenant_id, normalizedSlug, payload.company_name],
        client
      );

      const existingUser = await this.usersRepository.findByEmail(normalizedEmail, client);
      const user =
        existingUser ??
        (await this.usersRepository.createUser(
          {
            email: normalizedEmail,
            fullName: payload.owner_full_name,
            status: "ACTIVE"
          },
          client
        ));

      if (!existingUser) {
        await this.credentialsRepository.createCredential(
          {
            userId: user.id,
            passwordHash,
            passwordAlgorithm: "argon2id",
            passwordVersion: 1
          },
          client
        );
      } else {
        const credential = await this.findCredentialByUserId(user.id);
        if (!credential || !(await argon2.verify(credential.password_hash, payload.owner_password))) {
          throw new AuthHttpError(
            409,
            "OWNER_CREDENTIALS_MISMATCH",
            "The owner email already exists with different credentials."
          );
        }
      }

      const existingMembership = await this.tenantMembershipsRepository.findActiveMembership(
        user.id,
        payload.tenant_id,
        client
      );
      const membership =
        existingMembership ??
        (await this.tenantMembershipsRepository.createOwnerMembership(
          {
            userId: user.id,
            tenantId: payload.tenant_id,
            role: TenantRole.Owner,
            metadata: {
              source: "tenant-onboarding",
              idempotency_key: payload.idempotency_key
            }
          },
          client
        ));

      return {
        user_id: user.id,
        membership_id: membership.id,
        status: "ACTIVE"
      };
    });
  }

  async compensateOnboardingOwner(input: unknown) {
    const payload = parseOrThrow(compensateOnboardingOwnerSchema, input);

    return this.unitOfWork.runInTransaction("auth.compensate-onboarding-owner", async (client) => {
      await this.databaseService.query(
        "auth.tenant-memberships.remove-onboarding",
        `
          UPDATE tenant_memberships
          SET status = 'REMOVED',
              updated_at = now()
          WHERE tenant_id = $1::uuid
            AND metadata->>'source' = 'tenant-onboarding'
        `,
        [payload.tenant_id],
        client
      );
      await this.databaseService.query(
        "auth.tenant-workspaces.mark-onboarding-failed",
        `
          UPDATE tenant_workspaces
          SET status = 'ONBOARDING_FAILED',
              updated_at = now()
          WHERE id = $1::uuid
        `,
        [payload.tenant_id],
        client
      );
      return {
        tenant_id: payload.tenant_id,
        status: "COMPENSATED"
      };
    });
  }

  async activateOnboardingOwner(input: unknown) {
    const payload = parseOrThrow(compensateOnboardingOwnerSchema, input);
    await this.databaseService.query(
      "auth.tenant-workspaces.activate-onboarding",
      `
        UPDATE tenant_workspaces
        SET status = 'ACTIVE',
            updated_at = now()
        WHERE id = $1::uuid
      `,
      [payload.tenant_id]
    );

    return {
      tenant_id: payload.tenant_id,
      status: "ACTIVE"
    };
  }

  async login(input: unknown, sessionContext: { ipAddress: string | null; userAgent: string | null }) {
    const payload = parseOrThrow(loginSchema, input);
    const user = await this.usersRepository.findByEmail(payload.email.trim().toLowerCase());
    if (!user || user.status !== "ACTIVE") {
      throw new AuthUnauthorizedError();
    }

    const credential = await this.findCredentialByUserId(user.id);
    if (!credential || !(await argon2.verify(credential.password_hash, payload.password))) {
      throw new AuthUnauthorizedError();
    }

    const tenant = await this.findTenantBySlug(payload.tenant_slug.trim().toLowerCase());
    if (!tenant || tenant.status !== "ACTIVE") {
      throw new AuthUnauthorizedError();
    }

    const membership = await this.tenantMembershipsRepository.findActiveMembership(user.id, tenant.id);
    if (!membership) {
      throw new AuthUnauthorizedError();
    }

    await this.databaseService.query("auth.users.update-last-login", "UPDATE users SET last_login_at = now(), updated_at = now() WHERE id = $1", [user.id]);

    const accessToken = signAccessToken({
      user_id: user.id,
      tenant_id: tenant.id,
      roles: [membership.role],
      email: user.email
    });
    const refreshToken = createRefreshToken();
    await this.refreshSessionsRepository.createSession(
      {
        userId: user.id,
        tenantId: tenant.id,
        tokenHash: hashToken(refreshToken),
        sessionFingerprint: null,
        ipAddress: sessionContext.ipAddress,
        userAgent: sessionContext.userAgent,
        expiresAt: new Date(Date.now() + refreshTokenTtlMs())
      },
      this.databaseService.getPool()
    );

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.fullName ?? undefined
      },
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        name: tenant.name,
        status: tenant.status
      },
      roles: [membership.role]
    };
  }

  async refresh(input: unknown, sessionContext: { ipAddress: string | null; userAgent: string | null }) {
    const payload = parseOrThrow(refreshSchema, input);
    const tokenHash = hashToken(payload.refresh_token);
    const session = await this.refreshSessionsRepository.findActiveByTokenHash(tokenHash);
    if (!session) {
      throw new AuthUnauthorizedError("Refresh session is invalid or expired.");
    }

    const user = await this.findUserById(session.userId);
    const tenant = await this.findTenantById(session.tenantId);
    const membership = await this.tenantMembershipsRepository.findActiveMembership(session.userId, session.tenantId);
    if (!user || !tenant || !membership) {
      throw new AuthUnauthorizedError("Refresh session is no longer valid.");
    }

    const newRefreshToken = createRefreshToken();
    await this.unitOfWork.runInTransaction("auth.refresh-session", async (client) => {
      await this.revokeRefreshSession(tokenHash, "ROTATED", client);
      await this.refreshSessionsRepository.createSession(
        {
          userId: session.userId,
          tenantId: session.tenantId,
          tokenHash: hashToken(newRefreshToken),
          sessionFingerprint: null,
          ipAddress: sessionContext.ipAddress,
          userAgent: sessionContext.userAgent,
          expiresAt: new Date(Date.now() + refreshTokenTtlMs())
        },
        client
      );
    });

    return {
      access_token: signAccessToken({
        user_id: user.id,
        tenant_id: tenant.id,
        roles: [membership.role],
        email: user.email
      }),
      refresh_token: newRefreshToken
    };
  }

  async logout(input: unknown): Promise<void> {
    const payload = logoutSchema.parse(input ?? {});
    if (!payload.refresh_token) {
      return;
    }

    await this.revokeRefreshSession(hashToken(payload.refresh_token), "LOGOUT");
  }

  async getIdentity(accessToken: string) {
    const payload = verifyAccessToken(accessToken);
    const user = await this.findUserById(payload.user_id);
    const tenant = await this.findTenantById(payload.tenant_id);
    const membership = await this.tenantMembershipsRepository.findActiveMembership(payload.user_id, payload.tenant_id);
    if (!user || !tenant || !membership) {
      throw new AuthUnauthorizedError("Session is no longer valid.");
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        full_name: user.fullName ?? undefined
      },
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        name: tenant.name,
        status: tenant.status
      },
      roles: [membership.role]
    };
  }

  async createOwnerUser(command: CreateOwnerUserCommand): Promise<CreateOwnerUserResult> {
    if (!command.tenantId || !command.email || !command.password || !command.idempotencyKey) {
      throw new Error("invalid owner user command");
    }

    const normalizedEmail = command.email.trim().toLowerCase();
    const normalizedFullName = command.fullName.trim();
    const requestHash = createRequestHash({
      tenantId: command.tenantId,
      email: normalizedEmail,
      password: command.password,
      fullName: normalizedFullName
    });
    const passwordHash = await argon2.hash(command.password);
    const operation = "auth.create-owner-user";

    return this.unitOfWork.runInTransaction("auth.create-owner-user", async (client) => {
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
        return idempotencyRecord.responsePayload as CreateOwnerUserResult;
      }

      if (idempotencyRecord.status === "PENDING" && idempotencyRecord.responsePayload) {
        throw new IdempotencyOperationInProgressError("idempotent auth operation is already running");
      }

      const user = await this.usersRepository.createUser(
        {
          email: normalizedEmail,
          fullName: normalizedFullName,
          status: "ACTIVE"
        },
        client
      );

      await this.credentialsRepository.createCredential(
        {
          userId: user.id,
          passwordHash,
          passwordAlgorithm: "argon2id",
          passwordVersion: 1
        },
        client
      );

      await this.tenantMembershipsRepository.createOwnerMembership(
        {
          userId: user.id,
          tenantId: command.tenantId,
          role: TenantRole.Owner,
          metadata: {
            source: "tenant-onboarding"
          }
        },
        client
      );

      const response = {
        userId: user.id,
        status: user.status
      };

      await this.outboxRepository.appendAuthEvent(
        {
          tenantId: command.tenantId,
          userId: user.id,
          eventType: "USER_REGISTERED",
          payload: {
            userId: user.id,
            tenantId: command.tenantId,
            role: TenantRole.Owner
          },
          correlationId: command.idempotencyKey,
          traceId: null
        },
        client
      );

      await this.outboxRepository.enqueue(
        {
          aggregateType: "USER",
          aggregateId: user.id,
          eventType: "UserRegistered",
          schemaVersion: 1,
          payload: {
            user_id: user.id,
            tenant_id: command.tenantId,
            role: TenantRole.Owner,
            email: user.email
          }
        },
        client
      );

      await this.idempotencyRepository.markCompleted(operation, command.idempotencyKey, response, client);
      return response;
    });
  }

  private async insertTenantWorkspace(input: { slug: string; name: string; status: string }, executor: DatabaseExecutor) {
    try {
      const result = await this.databaseService.query<TenantWorkspaceRow>(
        "auth.tenant-workspaces.insert",
        `
          INSERT INTO tenant_workspaces (slug, name, status)
          VALUES ($1, $2, $3)
          RETURNING id, slug, name, status, created_at, updated_at
        `,
        [input.slug, input.name, input.status],
        executor
      );
      return result.rows[0];
    } catch (error) {
      if (isPostgresError(error, "23505")) {
        throw new AuthHttpError(409, "TENANT_SLUG_ALREADY_EXISTS", "Workspace slug is already registered.");
      }
      throw error;
    }
  }

  private async findTenantBySlug(slug: string): Promise<TenantWorkspaceRow | null> {
    const result = await this.databaseService.query<TenantWorkspaceRow>(
      "auth.tenant-workspaces.find-by-slug",
      `
        SELECT id, slug, name, status, created_at, updated_at
        FROM tenant_workspaces
        WHERE slug = $1
      `,
      [slug]
    );
    return result.rowCount === 0 ? null : result.rows[0];
  }

  private async findTenantById(id: string): Promise<TenantWorkspaceRow | null> {
    const result = await this.databaseService.query<TenantWorkspaceRow>(
      "auth.tenant-workspaces.find-by-id",
      `
        SELECT id, slug, name, status, created_at, updated_at
        FROM tenant_workspaces
        WHERE id = $1
      `,
      [id]
    );
    return result.rowCount === 0 ? null : result.rows[0];
  }

  private async findCredentialByUserId(userId: string): Promise<CredentialRow | null> {
    const result = await this.databaseService.query<CredentialRow>(
      "auth.credentials.find-by-user-id",
      `
        SELECT user_id, password_hash, password_algorithm, password_version
        FROM credentials
        WHERE user_id = $1
      `,
      [userId]
    );
    return result.rowCount === 0 ? null : result.rows[0];
  }

  private async findUserById(id: string) {
    const result = await this.databaseService.query<UserByIdRow>(
      "auth.users.find-by-id",
      `
        SELECT id, email, full_name, status, created_at, updated_at
        FROM users
        WHERE id = $1
          AND deleted_at IS NULL
      `,
      [id]
    );
    if (result.rowCount === 0) {
      return null;
    }

    return {
      id: result.rows[0].id,
      email: result.rows[0].email,
      fullName: result.rows[0].full_name,
      status: result.rows[0].status
    };
  }

  private async revokeRefreshSession(tokenHash: string, reason: string, executor?: DatabaseExecutor): Promise<void> {
    await this.databaseService.query(
      "auth.refresh-sessions.revoke-by-token-hash",
      `
        UPDATE refresh_sessions
        SET status = 'REVOKED',
            revoked_at = now(),
            revoke_reason = $2
        WHERE token_hash = $1
          AND status = 'ACTIVE'
      `,
      [tokenHash, reason],
      executor
    );
  }
}

type TenantWorkspaceRow = {
  [columnName: string]: unknown;
  id: string;
  slug: string;
  name: string;
  status: "ONBOARDING" | "ACTIVE" | "SUSPENDED" | "CANCELLED";
  created_at: Date;
  updated_at: Date;
};

type CredentialRow = {
  [columnName: string]: unknown;
  user_id: string;
  password_hash: string;
  password_algorithm: string;
  password_version: number;
};

type UserByIdRow = {
  [columnName: string]: unknown;
  id: string;
  email: string;
  full_name: string | null;
  status: string;
  created_at: Date;
  updated_at: Date;
};

type AccessTokenPayload = {
  user_id: string;
  tenant_id: string;
  roles: string[];
  email: string;
  iat?: number;
  exp?: number;
};

function createRequestHash(payload: {
  tenantId: string;
  email: string;
  password: string;
  fullName: string;
}): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        tenantId: payload.tenantId,
        email: payload.email,
        password: payload.password,
        fullName: payload.fullName
      })
    )
    .digest("hex");
}

function expiresInHours(hours: number): Date {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new AuthHttpError(400, "VALIDATION_ERROR", result.error.issues[0]?.message ?? "Invalid request.");
  }

  return result.data;
}

function createRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function accessTokenTtlSeconds(): number {
  return Number.parseInt(process.env.AUTH_ACCESS_TOKEN_TTL_SECONDS ?? "900", 10);
}

function refreshTokenTtlMs(): number {
  const seconds = Number.parseInt(process.env.AUTH_REFRESH_TOKEN_TTL_SECONDS ?? "604800", 10);
  return seconds * 1000;
}

function jwtSecret(): string {
  return process.env.AUTH_JWT_SECRET ?? "cloudtenants-local-development-secret";
}

function signAccessToken(payload: Omit<AccessTokenPayload, "iat" | "exp">): string {
  const issuedAt = Math.floor(Date.now() / 1000);
  const tokenPayload: AccessTokenPayload = {
    ...payload,
    iat: issuedAt,
    exp: issuedAt + accessTokenTtlSeconds()
  };
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64UrlEncode(JSON.stringify(tokenPayload));
  const signature = sign(`${header}.${body}`);
  return `${header}.${body}.${signature}`;
}

function verifyAccessToken(token: string): AccessTokenPayload {
  const [header, body, signature] = token.split(".");
  if (!header || !body || !signature) {
    throw new AuthUnauthorizedError("Access token is invalid.");
  }

  const expected = sign(`${header}.${body}`);
  if (!safeEqual(signature, expected)) {
    throw new AuthUnauthorizedError("Access token is invalid.");
  }

  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as AccessTokenPayload;
  if (!payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) {
    throw new AuthUnauthorizedError("Access token expired.");
  }

  return payload;
}

function sign(value: string): string {
  return createHmac("sha256", jwtSecret()).update(value).digest("base64url");
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function base64UrlEncode(value: string): string {
  return Buffer.from(value).toString("base64url");
}

function isPostgresError(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === code;
}
