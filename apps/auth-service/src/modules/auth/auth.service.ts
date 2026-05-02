import { Injectable } from "@nestjs/common";
import { TenantRole } from "../../common/enums/tenant-role.enum";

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

@Injectable()
export class AuthService {
  validateToken(accessToken: string): TokenIdentity {
    if (!accessToken) {
      throw new Error("access token is required");
    }

    throw new Error("JWT validation is not implemented yet");
  }

  createOwnerUser(command: CreateOwnerUserCommand) {
    if (!command.tenantId || !command.email || !command.password || !command.idempotencyKey) {
      throw new Error("invalid owner user command");
    }

    return {
      userId: "pending-generated-user-id",
      status: "ACTIVE"
    };
  }
}
