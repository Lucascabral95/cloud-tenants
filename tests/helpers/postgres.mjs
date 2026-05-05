import pg from "pg";
import { runtimeConfig } from "./runtime.mjs";

const { Pool } = pg;

export function createPool(database) {
  const config = runtimeConfig();
  return new Pool({
    host: config.postgresHost,
    port: config.postgresPort,
    user: config.postgresUser,
    password: config.postgresPassword,
    database
  });
}

export async function readOne(database, text, values = []) {
  const pool = createPool(database);
  try {
    const result = await pool.query(text, values);
    return result.rows[0] ?? null;
  } finally {
    await pool.end();
  }
}

export async function readMany(database, text, values = []) {
  const pool = createPool(database);
  try {
    const result = await pool.query(text, values);
    return result.rows;
  } finally {
    await pool.end();
  }
}

export async function execute(database, text, values = []) {
  const pool = createPool(database);
  try {
    const result = await pool.query(text, values);
    return {
      rowCount: result.rowCount,
      rows: result.rows
    };
  } finally {
    await pool.end();
  }
}
