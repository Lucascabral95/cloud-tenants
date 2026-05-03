import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import { AuthUser, mapUserRow, UserRow } from "./auth.mapper";
import { SELECT_USER_BY_EMAIL_SQL, INSERT_USER_SQL } from "./auth.queries";
import { translateAuthStorageError } from "./auth.errors";

@Injectable()
export class UsersRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findByEmail(email: string, executor?: DatabaseExecutor): Promise<AuthUser | null> {
    const result = await this.databaseService.query<UserRow>(
      "auth.users.find-by-email",
      SELECT_USER_BY_EMAIL_SQL,
      [email],
      executor
    );

    return result.rowCount === 0 ? null : mapUserRow(result.rows[0]);
  }

  async createUser(
    input: { email: string; fullName: string; status: string },
    executor: DatabaseExecutor
  ): Promise<AuthUser> {
    try {
      const result = await this.databaseService.query<UserRow>(
        "auth.users.insert",
        INSERT_USER_SQL,
        [input.email, input.fullName, input.status],
        executor
      );

      return mapUserRow(result.rows[0]);
    } catch (error) {
      throw translateAuthStorageError(error);
    }
  }
}
