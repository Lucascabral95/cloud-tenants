import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import { AuthTenantMembership, mapTenantMembershipRow, TenantMembershipRow } from "./auth.mapper";
import {
  INSERT_OWNER_MEMBERSHIP_SQL,
  SELECT_ACTIVE_MEMBERSHIP_SQL
} from "./auth.queries";
import { translateAuthStorageError } from "./auth.errors";

@Injectable()
export class TenantMembershipsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findActiveMembership(
    userId: string,
    tenantId: string,
    executor?: DatabaseExecutor
  ): Promise<AuthTenantMembership | null> {
    const result = await this.databaseService.query<TenantMembershipRow>(
      "auth.tenant-memberships.find-active",
      SELECT_ACTIVE_MEMBERSHIP_SQL,
      [userId, tenantId],
      executor
    );

    return result.rowCount === 0 ? null : mapTenantMembershipRow(result.rows[0]);
  }

  async createOwnerMembership(
    input: { userId: string; tenantId: string; role: string; metadata: Record<string, unknown> },
    executor: DatabaseExecutor
  ): Promise<AuthTenantMembership> {
    try {
      const result = await this.databaseService.query<TenantMembershipRow>(
        "auth.tenant-memberships.insert-owner",
        INSERT_OWNER_MEMBERSHIP_SQL,
        [input.userId, input.tenantId, input.role, "ACTIVE", input.metadata],
        executor
      );

      return mapTenantMembershipRow(result.rows[0]);
    } catch (error) {
      throw translateAuthStorageError(error);
    }
  }
}
