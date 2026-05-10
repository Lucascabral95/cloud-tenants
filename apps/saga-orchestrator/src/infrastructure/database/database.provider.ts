import { Provider } from "@nestjs/common";
import { DATABASE_POOL } from "./database.constants";
import { DatabasePool, DatabasePoolConstructor } from "./database.types";

const DEFAULT_POOL_MAX = 10;
const DEFAULT_IDLE_TIMEOUT_MS = 10_000;
const DEFAULT_CONNECTION_TIMEOUT_MS = 5_000;
const { Pool } = require("pg") as { Pool: DatabasePoolConstructor };

function parseInteger(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function shouldUseInsecureSsl(): boolean {
  return process.env.SAGA_DATABASE_SSL_REJECT_UNAUTHORIZED !== "true";
}

export const databasePoolProvider: Provider = {
  provide: DATABASE_POOL,
  useFactory: (): DatabasePool => {
    const connectionString = process.env.ORCHESTRATOR_DATABASE_URL;
    if (!connectionString) {
      throw new Error("ORCHESTRATOR_DATABASE_URL is required");
    }

    return new Pool({
      application_name: "cloudtenants-saga-orchestrator",
      connectionString,
      ssl: shouldUseInsecureSsl() ? { rejectUnauthorized: false } : { rejectUnauthorized: true },
      max: parseInteger(process.env.SAGA_DATABASE_POOL_MAX, DEFAULT_POOL_MAX),
      idleTimeoutMillis: parseInteger(process.env.SAGA_DATABASE_IDLE_TIMEOUT_MS, DEFAULT_IDLE_TIMEOUT_MS),
      connectionTimeoutMillis: parseInteger(
        process.env.SAGA_DATABASE_CONNECTION_TIMEOUT_MS,
        DEFAULT_CONNECTION_TIMEOUT_MS
      )
    });
  }
};
