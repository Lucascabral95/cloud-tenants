import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { requestJson, waitFor } from "./runtime.mjs";

const execFileAsync = promisify(execFile);
const composeFile = "deploy/compose/docker-compose.yml";

const serviceHealthUrls = {
  "auth-service": "http://localhost:3002/health",
  "billing-service": "http://localhost:3003/health",
  "saga-orchestrator": "http://localhost:3004/health",
  "tenant-service": "http://localhost:8082/health",
  "usage-service": "http://localhost:8083/health",
  "audit-service": "http://localhost:8085/health",
  gateway: "http://localhost:8080/health"
};

export async function stopService(serviceName) {
  await dockerCompose(["stop", serviceName]);
}

export async function startService(serviceName) {
  await dockerCompose(["up", "-d", serviceName]);
  await waitForService(serviceName);
}

export async function restartService(serviceName) {
  await dockerCompose(["restart", serviceName]);
  await waitForService(serviceName);
}

export async function withServiceStopped(serviceName, callback) {
  await stopService(serviceName);
  try {
    return await callback();
  } finally {
    await startService(serviceName);
  }
}

export async function waitForService(serviceName) {
  const healthUrl = serviceHealthUrls[serviceName];
  if (!healthUrl) {
    return;
  }

  await waitFor(
    `${serviceName} health`,
    async () => {
      const health = await requestJson(healthUrl, { method: "GET" });
      if (health.response.status !== 200) {
        throw new Error(`${serviceName} returned ${health.response.status}`);
      }
      return health;
    },
    { timeoutMs: 60_000, intervalMs: 1_000 }
  );
}

async function dockerCompose(args) {
  try {
    await execFileAsync("docker", ["compose", "-f", composeFile, ...args], {
      cwd: new URL("../..", import.meta.url)
    });
  } catch (error) {
    const stderr = error?.stderr ? ` ${error.stderr}` : "";
    throw new Error(`docker compose ${args.join(" ")} failed.${stderr}`);
  }
}
