import { Provider } from "@nestjs/common";
import { DATABASE_POOL } from "./database.constants";
import { DatabasePool, DatabasePoolConfiguration, DatabasePoolConstructor } from "./database.types";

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
      max: parseInteger(process.env.BILLING_DATABASE_POOL_MAX, DEFAULT_POOL_MAX),
      idleTimeoutMillis: parseInteger(process.env.BILLING_DATABASE_IDLE_TIMEOUT_MS, DEFAULT_IDLE_TIMEOUT_MS),
      connectionTimeoutMillis: parseInteger(
        process.env.BILLING_DATABASE_CONNECTION_TIMEOUT_MS,
        DEFAULT_CONNECTION_TIMEOUT_MS
      )
    };
    const ssl = resolveSslConfig(connectionString);
    if (ssl) {
      configuration.ssl = ssl;
    }

    return new Pool(configuration);
  }
};
