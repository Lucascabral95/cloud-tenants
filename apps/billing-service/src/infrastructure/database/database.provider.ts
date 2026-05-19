import { Logger, Provider } from "@nestjs/common";
import { DATABASE_POOL } from "./database.constants";
import { DatabasePool, DatabasePoolConfiguration, DatabasePoolConstructor } from "./database.types";

const DEFAULT_POOL_MAX = 20;
const DEFAULT_POOL_MIN = 2;
const DEFAULT_IDLE_TIMEOUT_MS = 30_000;
const DEFAULT_CONNECTION_TIMEOUT_MS = 5_000;
const DEFAULT_MAX_LIFETIME_SECONDS = 1_800;
const DEFAULT_MAX_USES = 7_500;
const DEFAULT_QUERY_TIMEOUT_MS = 15_000;
const DEFAULT_STATEMENT_TIMEOUT_MS = 15_000;
const DEFAULT_IDLE_IN_TRANSACTION_TIMEOUT_MS = 10_000;
const DEFAULT_KEEP_ALIVE = true;
const DEFAULT_ALLOW_EXIT_ON_IDLE = false;
const { Pool } = require("pg") as { Pool: DatabasePoolConstructor };
const logger = new Logger("BillingDatabasePoolProvider");

function parseInteger(value: string | undefined, fallback: number, minimum = 0): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed < minimum) {
    return fallback;
  }
  return parsed;
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (!value) {
    return fallback;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === "true") {
    return true;
  }
  if (normalized === "false") {
    return false;
  }
  return fallback;
}

function resolveSslConfig(connectionString: string): DatabasePoolConfiguration["ssl"] {
  const sslMode = readSslMode(connectionString);
  if (sslMode === "disable") {
    return undefined;
  }

  return {
    rejectUnauthorized: process.env.BILLING_DATABASE_SSL_REJECT_UNAUTHORIZED === "true"
  };
}

function readSslMode(connectionString: string): string | undefined {
  try {
    return new URL(connectionString).searchParams.get("sslmode")?.toLowerCase();
  } catch {
    return undefined;
  }
}

export const databasePoolProvider: Provider = {
  provide: DATABASE_POOL,
  useFactory: (): DatabasePool => {
    const connectionString = process.env.BILLING_DATABASE_URL;
    if (!connectionString) {
      throw new Error("BILLING_DATABASE_URL is required");
    }

    const configuration: DatabasePoolConfiguration = {
      application_name: "cloudtenants-billing-service",
      connectionString,
      max: parseInteger(process.env.BILLING_DATABASE_POOL_MAX, DEFAULT_POOL_MAX, 1),
      min: parseInteger(process.env.BILLING_DATABASE_POOL_MIN, DEFAULT_POOL_MIN, 0),
      idleTimeoutMillis: parseInteger(process.env.BILLING_DATABASE_IDLE_TIMEOUT_MS, DEFAULT_IDLE_TIMEOUT_MS, 1),
      connectionTimeoutMillis: parseInteger(
        process.env.BILLING_DATABASE_CONNECTION_TIMEOUT_MS,
        DEFAULT_CONNECTION_TIMEOUT_MS,
        1
      ),
      maxLifetimeSeconds: parseInteger(
        process.env.BILLING_DATABASE_MAX_LIFETIME_SECONDS,
        DEFAULT_MAX_LIFETIME_SECONDS,
        1
      ),
      maxUses: parseInteger(process.env.BILLING_DATABASE_MAX_USES, DEFAULT_MAX_USES, 1),
      query_timeout: parseInteger(process.env.BILLING_DATABASE_QUERY_TIMEOUT_MS, DEFAULT_QUERY_TIMEOUT_MS, 1),
      statement_timeout: parseInteger(
        process.env.BILLING_DATABASE_STATEMENT_TIMEOUT_MS,
        DEFAULT_STATEMENT_TIMEOUT_MS,
        1
      ),
      idle_in_transaction_session_timeout: parseInteger(
        process.env.BILLING_DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MS,
        DEFAULT_IDLE_IN_TRANSACTION_TIMEOUT_MS,
        1
      ),
      keepAlive: parseBoolean(process.env.BILLING_DATABASE_KEEP_ALIVE, DEFAULT_KEEP_ALIVE),
      allowExitOnIdle: parseBoolean(process.env.BILLING_DATABASE_ALLOW_EXIT_ON_IDLE, DEFAULT_ALLOW_EXIT_ON_IDLE)
    };
    configuration.min = Math.min(configuration.min ?? 0, configuration.max);
    const ssl = resolveSslConfig(connectionString);
    if (ssl) {
      configuration.ssl = ssl;
    }

    const pool = new Pool(configuration);
    pool.on("error", (error) => {
      logger.error(
        JSON.stringify({
          service: "billing-service",
          component: "database-pool",
          error: error.message
        })
      );
    });
    return pool;
  }
};
