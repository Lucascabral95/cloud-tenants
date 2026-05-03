import { Injectable } from "@nestjs/common";
import * as argon2 from "argon2";
import { createHash } from "node:crypto";
import { UnitOfWork } from "../../infrastructure/database/unit-of-work";
import { TenantRole } from "../../common/enums/tenant-role.enum";
import {
  IdempotencyConflictError,
  IdempotencyOperationInProgressError
} from "./infrastructure/postgres/auth.errors";
import { CredentialsRepository } from "./infrastructure/postgres/credentials.repository";
import { IdempotencyRepository } from "./infrastructure/postgres/idempotency.repository";
import { OutboxRepository } from "./infrastructure/postgres/outbox.repository";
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

@Injectable()
export class AuthService {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly usersRepository: UsersRepository,
    private readonly credentialsRepository: CredentialsRepository,
    private readonly tenantMembershipsRepository: TenantMembershipsRepository,
    private readonly idempotencyRepository: IdempotencyRepository,
    private readonly outboxRepository: OutboxRepository
  ) {}

  validateToken(accessToken: string): TokenIdentity {
    if (!accessToken) {
      throw new Error("access token is required");
    }

    throw new Error("JWT validation is not implemented yet");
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
}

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
