import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import { AuthRefreshSession, mapRefreshSessionRow, RefreshSessionRow } from "./auth.mapper";
import {
  INSERT_REFRESH_SESSION_SQL,
  SELECT_ACTIVE_REFRESH_SESSION_BY_TOKEN_HASH_SQL
} from "./auth.queries";
import { translateAuthStorageError } from "./auth.errors";

@Injectable()
export class RefreshSessionsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findActiveByTokenHash(
    tokenHash: string,
    executor?: DatabaseExecutor
  ): Promise<AuthRefreshSession | null> {
    const result = await this.databaseService.query<RefreshSessionRow>(
      "auth.refresh-sessions.find-active-by-token-hash",
      SELECT_ACTIVE_REFRESH_SESSION_BY_TOKEN_HASH_SQL,
      [tokenHash],
      executor
    );

    return result.rowCount === 0 ? null : mapRefreshSessionRow(result.rows[0]);
  }

  async createSession(
    input: {
      userId: string;
      tenantId: string;
      tokenHash: string;
      sessionFingerprint: string | null;
      ipAddress: string | null;
      userAgent: string | null;
      expiresAt: Date;
    },
    executor: DatabaseExecutor
  ): Promise<AuthRefreshSession> {
    try {
      const result = await this.databaseService.query<RefreshSessionRow>(
        "auth.refresh-sessions.insert",
        INSERT_REFRESH_SESSION_SQL,
        [
          input.userId,
          input.tenantId,
          input.tokenHash,
          input.sessionFingerprint,
          input.ipAddress,
          input.userAgent,
          input.expiresAt
        ],
        executor
      );

      return mapRefreshSessionRow(result.rows[0]);
    } catch (error) {
      throw translateAuthStorageError(error);
    }
  }
}
