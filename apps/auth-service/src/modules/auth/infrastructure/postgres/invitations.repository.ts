import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import { AuthInvitation, InvitationRow, mapInvitationRow } from "./auth.mapper";
import { SELECT_PENDING_INVITATION_BY_EMAIL_SQL } from "./auth.queries";

@Injectable()
export class InvitationsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findPendingByTenantAndEmail(
    tenantId: string,
    email: string,
    executor?: DatabaseExecutor
  ): Promise<AuthInvitation | null> {
    const result = await this.databaseService.query<InvitationRow>(
      "auth.invitations.find-pending-by-tenant-and-email",
      SELECT_PENDING_INVITATION_BY_EMAIL_SQL,
      [tenantId, email],
      executor
    );

    return result.rowCount === 0 ? null : mapInvitationRow(result.rows[0]);
  }
}
