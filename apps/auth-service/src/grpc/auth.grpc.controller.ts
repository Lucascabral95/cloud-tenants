import { Controller } from "@nestjs/common";
import { GrpcMethod } from "@nestjs/microservices";
import { AuthService } from "../modules/auth/auth.service";

@Controller()
export class AuthGrpcController {
  constructor(private readonly authService: AuthService) {}

  @GrpcMethod("AuthService", "ValidateToken")
  validateToken(request: { accessToken: string }) {
    const identity = this.authService.validateToken(request.accessToken);
    return {
      userId: identity.userId,
      tenantId: identity.tenantId,
      roles: identity.roles
    };
  }

  @GrpcMethod("AuthService", "CreateOwnerUser")
  createOwnerUser(request: {
    tenantId: string;
    email: string;
    password: string;
    fullName: string;
    idempotencyKey: string;
  }) {
    return this.authService.createOwnerUser(request);
  }
}
