import { randomUUID } from "node:crypto";

export function runtimeConfig() {
  return {
    gatewayBaseUrl: process.env.GATEWAY_BASE_URL ?? "http://localhost:8080/api/v1",
    postgresHost: process.env.POSTGRES_HOST ?? "localhost",
    postgresPort: Number.parseInt(process.env.POSTGRES_PORT ?? "5432", 10),
    postgresUser: process.env.POSTGRES_USER ?? "cloudtenants",
    postgresPassword: process.env.POSTGRES_PASSWORD ?? "cloudtenants",
    internalApiToken: process.env.INTERNAL_API_TOKEN ?? "cloudtenants-internal-token"
  };
}

export function uniqueSlug(prefix = "tenant") {
  const segment = randomUUID().slice(0, 8).toLowerCase();
  return `${prefix}-${segment}`;
}

export function uniqueEmail(prefix = "owner") {
  const segment = randomUUID().slice(0, 8).toLowerCase();
  return `${prefix}-${segment}@cloudtenants.test`;
}

export function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

export function sleep(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

export async function waitFor(label, callback, options = {}) {
  const timeoutMs = options.timeoutMs ?? 30_000;
  const intervalMs = options.intervalMs ?? 500;
  const startedAt = Date.now();
  let lastError = null;

  while (Date.now() - startedAt < timeoutMs) {
    try {
      return await callback();
    } catch (error) {
      lastError = error;
      await sleep(intervalMs);
    }
  }

  const details = lastError instanceof Error ? ` Last error: ${lastError.message}` : "";
  throw new Error(`Timed out waiting for ${label}.${details}`);
}

export async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {})
    }
  });

  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { response, body };
}

export function assertStatus(response, expected) {
  if (response.status !== expected) {
    throw new Error(`Expected status ${expected} but got ${response.status}`);
  }
}
