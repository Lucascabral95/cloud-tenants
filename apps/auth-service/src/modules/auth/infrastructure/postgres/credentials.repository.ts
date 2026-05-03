import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import { INSERT_CREDENTIAL_SQL } from "./auth.queries";
import { translateAuthStorageError } from "./auth.errors";

@Injectable()
export class CredentialsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async createCredential(
    input: {
      userId: string;
      passwordHash: string;
      passwordAlgorithm: string;
      passwordVersion: number;
    },
    executor: DatabaseExecutor
  ): Promise<void> {
    try {
      await this.databaseService.query(
        "auth.credentials.insert",
        INSERT_CREDENTIAL_SQL,
        [input.userId, input.passwordHash, input.passwordAlgorithm, input.passwordVersion],
        executor
      );
    } catch (error) {
      throw translateAuthStorageError(error);
    }
  }
}
