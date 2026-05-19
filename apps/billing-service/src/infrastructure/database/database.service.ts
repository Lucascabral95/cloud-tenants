import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { DATABASE_POOL } from "./database.constants";
import {
  DatabaseExecutor,
  DatabasePool,
  DatabaseQueryConfig,
  DatabaseQueryResult,
  DatabaseQueryResultRow
} from "./database.types";

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private ready = false;

  constructor(@Inject(DATABASE_POOL) private readonly pool: DatabasePool) {}

  async onModuleInit(): Promise<void> {
    await this.checkReadiness();
    this.ready = true;
  }

  async onModuleDestroy(): Promise<void> {
    this.ready = false;
    await this.pool.end();
  }

  getPool(): DatabasePool {
    return this.pool;
  }

  async checkReadiness(): Promise<void> {
    await this.query("billing.database.healthcheck", "SELECT 1 AS ok");
  }

  getPoolStats() {
    return {
      ready: this.ready,
      totalConnections: this.pool.totalCount,
      idleConnections: this.pool.idleCount,
      waitingRequests: this.pool.waitingCount,
      maxConnections: this.pool.options?.max ?? null,
      minConnections: this.pool.options?.min ?? null
    };
  }

  async query<TRow extends DatabaseQueryResultRow>(
    queryName: string,
    text: string,
    values: readonly unknown[] = [],
    executor: DatabaseExecutor = this.pool
  ): Promise<DatabaseQueryResult<TRow>> {
    const startedAt = process.hrtime.bigint();
    const config: DatabaseQueryConfig = {
      name: queryName,
      text,
      values: [...values]
    };

    try {
      const result = await executor.query<TRow>(config);
      this.logQuery(queryName, startedAt, true);
      return result;
    } catch (error) {
      this.logQuery(queryName, startedAt, false, error);
      throw error;
    }
  }

  private logQuery(queryName: string, startedAt: bigint, success: boolean, error?: unknown): void {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const payload = JSON.stringify({
      service: "billing-service",
      query_name: queryName,
      duration_ms: Number(durationMs.toFixed(2)),
      success
    });

    if (success) {
      this.logger.log(payload);
      return;
    }

    const errorMessage = error instanceof Error ? error.message : "unknown database error";
    this.logger.error(`${payload} ${JSON.stringify({ error: errorMessage })}`);
  }
}
