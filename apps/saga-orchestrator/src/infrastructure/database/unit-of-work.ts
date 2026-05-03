import { Inject, Injectable, Logger } from "@nestjs/common";
import { DATABASE_POOL } from "./database.constants";
import { DatabaseService } from "./database.service";
import { DatabasePool, DatabasePoolClient } from "./database.types";

@Injectable()
export class UnitOfWork {
  private readonly logger = new Logger(UnitOfWork.name);

  constructor(
    @Inject(DATABASE_POOL) private readonly pool: DatabasePool,
    private readonly databaseService: DatabaseService
  ) {}

  async runInTransaction<T>(
    transactionName: string,
    operation: (client: DatabasePoolClient) => Promise<T>
  ): Promise<T> {
    const client = await this.pool.connect();
    const startedAt = process.hrtime.bigint();

    try {
      await this.databaseService.query(`${transactionName}.begin`, "BEGIN", [], client);
      const result = await operation(client);
      await this.databaseService.query(`${transactionName}.commit`, "COMMIT", [], client);
      this.logger.log(
        JSON.stringify({
          service: "saga-orchestrator",
          transaction_name: transactionName,
          duration_ms: Number((Number(process.hrtime.bigint() - startedAt) / 1_000_000).toFixed(2)),
          success: true
        })
      );
      return result;
    } catch (error) {
      try {
        await this.databaseService.query(`${transactionName}.rollback`, "ROLLBACK", [], client);
      } catch (rollbackError) {
        const rollbackMessage =
          rollbackError instanceof Error ? rollbackError.message : "unknown rollback error";
        this.logger.error(
          JSON.stringify({
            service: "saga-orchestrator",
            transaction_name: transactionName,
            rollback_error: rollbackMessage
          })
        );
      }

      this.logger.error(
        JSON.stringify({
          service: "saga-orchestrator",
          transaction_name: transactionName,
          duration_ms: Number((Number(process.hrtime.bigint() - startedAt) / 1_000_000).toFixed(2)),
          success: false,
          error: error instanceof Error ? error.message : "unknown transaction error"
        })
      );
      throw error;
    } finally {
      client.release();
    }
  }
}
