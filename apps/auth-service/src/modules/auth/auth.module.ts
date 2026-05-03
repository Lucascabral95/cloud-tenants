import { Module } from "@nestjs/common";
import { AuthGrpcController } from "../../grpc/auth.grpc.controller";
import { AuthHttpController } from "./auth.http.controller";
import { CredentialsRepository } from "./infrastructure/postgres/credentials.repository";
import { IdempotencyRepository } from "./infrastructure/postgres/idempotency.repository";
import { InvitationsRepository } from "./infrastructure/postgres/invitations.repository";
import { OutboxRepository } from "./infrastructure/postgres/outbox.repository";
import { RefreshSessionsRepository } from "./infrastructure/postgres/refresh-sessions.repository";
import { TenantMembershipsRepository } from "./infrastructure/postgres/tenant-memberships.repository";
import { UsersRepository } from "./infrastructure/postgres/users.repository";
import { AuthService } from "./auth.service";

@Module({
  controllers: [AuthGrpcController, AuthHttpController],
  providers: [
    AuthService,
    UsersRepository,
    CredentialsRepository,
    TenantMembershipsRepository,
    RefreshSessionsRepository,
    InvitationsRepository,
    IdempotencyRepository,
    OutboxRepository
  ],
  exports: [AuthService]
})
export class AuthModule {}
