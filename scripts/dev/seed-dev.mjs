import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const defaults = {
  gatewayBaseUrl: process.env.GATEWAY_BASE_URL ?? "http://localhost:8080/api/v1",
  tenantSlug: process.env.SEED_TENANT ?? "acme-ops",
  companyName: process.env.SEED_COMPANY ?? "Acme Operations",
  ownerEmail: process.env.SEED_EMAIL ?? "owner@acme-ops.test",
  ownerPassword: process.env.SEED_PASSWORD ?? "CloudTenants1!",
  ownerFullName: process.env.SEED_OWNER_NAME ?? "Acme Owner",
  initialPlanCode: process.env.SEED_INITIAL_PLAN ?? "FREE",
  upgradePlan: process.env.SEED_UPGRADE_PLAN ?? ""
};

function parseArgs(argv) {
  const args = { ...defaults };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = argv[index + 1];
    if (arg === "--tenant" && next) {
      args.tenantSlug = next;
      index += 1;
    } else if (arg === "--email" && next) {
      args.ownerEmail = next;
      index += 1;
    } else if (arg === "--company" && next) {
      args.companyName = next;
      index += 1;
    } else if (arg === "--password" && next) {
      args.ownerPassword = next;
      index += 1;
    } else if (arg === "--owner-name" && next) {
      args.ownerFullName = next;
      index += 1;
    } else if (arg === "--upgrade-plan" && next) {
      args.upgradePlan = next.toUpperCase();
      index += 1;
    } else if (arg === "--gateway" && next) {
      args.gatewayBaseUrl = next.replace(/\/$/, "");
      index += 1;
    } else if (arg === "--help") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown or incomplete option: ${arg}`);
    }
  }

  args.gatewayBaseUrl = args.gatewayBaseUrl.replace(/\/$/, "");
  return args;
}

function printHelp() {
  console.log(`
Usage:
  node scripts/dev/seed-dev.mjs
  node scripts/dev/seed-dev.mjs --tenant acme-ops --email owner@acme-ops.test
  node scripts/dev/seed-dev.mjs --upgrade-plan PRO

Environment:
  GATEWAY_BASE_URL=http://localhost:8080/api/v1
  SEED_TENANT=acme-ops
  SEED_EMAIL=owner@acme-ops.test
  SEED_PASSWORD=CloudTenants1!
  SEED_UPGRADE_PLAN=PRO
`.trim());
}

function idempotencyKey(prefix, value) {
  return `${prefix}-${value}`.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 120);
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function requestJson(url, options = {}) {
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

function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

async function waitFor(label, callback, options = {}) {
  const timeoutMs = options.timeoutMs ?? 45_000;
  const intervalMs = options.intervalMs ?? 750;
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

async function login(config) {
  return requestJson(`${config.gatewayBaseUrl}/auth/login`, {
    method: "POST",
    body: JSON.stringify({
      email: config.ownerEmail,
      password: config.ownerPassword,
      tenant_slug: config.tenantSlug
    })
  });
}

async function registerTenant(config) {
  return requestJson(`${config.gatewayBaseUrl}/auth/register-company`, {
    method: "POST",
    headers: {
      "Idempotency-Key": idempotencyKey("seed-register", config.tenantSlug)
    },
    body: JSON.stringify({
      company_name: config.companyName,
      tenant_slug: config.tenantSlug,
      owner_email: config.ownerEmail,
      owner_password: config.ownerPassword,
      owner_full_name: config.ownerFullName,
      initial_plan_code: config.initialPlanCode
    })
  });
}

async function ensureSession(config) {
  const existingLogin = await login(config);
  if (existingLogin.response.status === 200) {
    return { login: existingLogin, createdTenant: false };
  }

  const register = await registerTenant(config);
  if (register.response.status !== 202) {
    const secondLogin = await login(config);
    if (secondLogin.response.status === 200) {
      return { login: secondLogin, createdTenant: false };
    }

    throw new Error(
      `Unable to register or login seed tenant. Register returned ${register.response.status}; login returned ${secondLogin.response.status}. ` +
      `If tenant '${config.tenantSlug}' already exists, verify owner email and password.`
    );
  }

  await waitFor(`tenant onboarding ${config.tenantSlug}`, async () => {
    const status = await requestJson(`${config.gatewayBaseUrl}/auth/onboarding-status/${register.body.saga_id}`, {
      method: "GET"
    });

    if (status.response.status !== 200) {
      throw new Error(`Onboarding status returned ${status.response.status}`);
    }

    if (status.body?.status === "COMPLETED") {
      return status.body;
    }

    if (["FAILED", "COMPENSATED", "COMPENSATION_FAILED"].includes(status.body?.status)) {
      throw new Error(`Onboarding ended with ${status.body.status}`);
    }

    throw new Error(`Onboarding is ${status.body?.status}`);
  });

  const createdLogin = await waitFor(`login readiness ${config.tenantSlug}`, async () => {
    const attempt = await login(config);
    if (attempt.response.status !== 200) {
      throw new Error(`Login returned ${attempt.response.status}`);
    }
    return attempt;
  });

  return { login: createdLogin, createdTenant: true };
}

async function listLabels(config, token) {
  const labels = await requestJson(`${config.gatewayBaseUrl}/projects/labels`, {
    method: "GET",
    headers: bearer(token)
  });

  if (labels.response.status !== 200) {
    throw new Error(`Unable to list labels. Status ${labels.response.status}`);
  }

  return labels.body?.items ?? [];
}

async function ensureLabels(config, token) {
  const desiredLabels = [
    { name: "Platform", color: "#0EA5E9" },
    { name: "Billing", color: "#F59E0B" },
    { name: "Security", color: "#EF4444" },
    { name: "Customer Ops", color: "#10B981" }
  ];

  const existing = await listLabels(config, token);
  const byName = new Map(existing.map((label) => [label.name.toLowerCase(), label]));

  for (const label of desiredLabels) {
    if (byName.has(label.name.toLowerCase())) {
      continue;
    }

    const created = await requestJson(`${config.gatewayBaseUrl}/projects/labels`, {
      method: "POST",
      headers: bearer(token),
      body: JSON.stringify(label)
    });

    if (![200, 201, 409].includes(created.response.status)) {
      throw new Error(`Unable to create label ${label.name}. Status ${created.response.status}`);
    }
  }

  const refreshed = await listLabels(config, token);
  return new Map(refreshed.map((label) => [label.name, label]));
}

async function findProjectByName(config, token, name) {
  const list = await requestJson(`${config.gatewayBaseUrl}/projects?search=${encodeURIComponent(name)}`, {
    method: "GET",
    headers: bearer(token)
  });

  if (list.response.status !== 200) {
    throw new Error(`Unable to list projects. Status ${list.response.status}`);
  }

  return (list.body?.items ?? []).find((project) => project.name === name) ?? null;
}

async function getProjectDetail(config, token, projectId) {
  const detail = await requestJson(`${config.gatewayBaseUrl}/projects/${projectId}`, {
    method: "GET",
    headers: bearer(token)
  });

  if (detail.response.status !== 200) {
    throw new Error(`Unable to fetch project detail ${projectId}. Status ${detail.response.status}`);
  }

  return detail.body;
}

async function ensureProject(config, token, userId, labelsByName, project) {
  const existing = await findProjectByName(config, token, project.name);
  let projectRecord = existing;

  if (!projectRecord) {
    const labelIds = project.labels
      .map((name) => labelsByName.get(name)?.id)
      .filter(Boolean);

    const created = await requestJson(`${config.gatewayBaseUrl}/projects`, {
      method: "POST",
      headers: {
        ...bearer(token),
        "Idempotency-Key": idempotencyKey("seed-project", `${config.tenantSlug}-${project.key}`)
      },
      body: JSON.stringify({
        name: project.name,
        description: project.description,
        priority: project.priority,
        due_date: project.dueDate,
        owner_user_id: userId,
        labels: labelIds
      })
    });

    if (![200, 201].includes(created.response.status)) {
      throw new Error(`Unable to create project ${project.name}. Status ${created.response.status}`);
    }

    projectRecord = created.body;
  }

  const labelIds = project.labels
    .map((name) => labelsByName.get(name)?.id)
    .filter(Boolean);

  const updated = await requestJson(`${config.gatewayBaseUrl}/projects/${projectRecord.id}`, {
    method: "PATCH",
    headers: bearer(token),
    body: JSON.stringify({
      priority: project.priority,
      health: project.health,
      status: project.status,
      labels: labelIds
    })
  });

  if (![200, 204].includes(updated.response.status)) {
    throw new Error(`Unable to update project ${project.name}. Status ${updated.response.status}`);
  }

  const detail = await getProjectDetail(config, token, projectRecord.id);
  const tasks = detail.tasks ?? [];
  const notes = detail.notes ?? [];

  for (const task of project.tasks) {
    const existingTask = tasks.find((candidate) => candidate.title === task.title);
    if (existingTask) {
      if (task.done && existingTask.status !== "DONE") {
        const updatedExistingTask = await requestJson(`${config.gatewayBaseUrl}/projects/${projectRecord.id}/tasks/${existingTask.id}`, {
          method: "PATCH",
          headers: bearer(token),
          body: JSON.stringify({ status: "DONE" })
        });

        if (updatedExistingTask.response.status !== 200) {
          throw new Error(`Unable to update existing task ${task.title}. Status ${updatedExistingTask.response.status}`);
        }
      }
      continue;
    }

    const createdTask = await requestJson(`${config.gatewayBaseUrl}/projects/${projectRecord.id}/tasks`, {
      method: "POST",
      headers: {
        ...bearer(token),
        "Idempotency-Key": idempotencyKey("seed-task", `${projectRecord.id}-${task.title}`)
      },
      body: JSON.stringify({
        title: task.title,
        assignee_user_id: userId,
        due_date: task.dueDate
      })
    });

    if (![200, 201].includes(createdTask.response.status)) {
      throw new Error(`Unable to create task ${task.title}. Status ${createdTask.response.status}`);
    }

    if (task.done) {
      const updatedCreatedTask = await requestJson(`${config.gatewayBaseUrl}/projects/${projectRecord.id}/tasks/${createdTask.body.id}`, {
        method: "PATCH",
        headers: bearer(token),
        body: JSON.stringify({ status: "DONE" })
      });

      if (updatedCreatedTask.response.status !== 200) {
        throw new Error(`Unable to mark task ${task.title} as done. Status ${updatedCreatedTask.response.status}`);
      }
    }
  }

  for (const note of project.notes) {
    if (notes.some((existingNote) => existingNote.body === note)) {
      continue;
    }

    const createdNote = await requestJson(`${config.gatewayBaseUrl}/projects/${projectRecord.id}/notes`, {
      method: "POST",
      headers: {
        ...bearer(token),
        "Idempotency-Key": idempotencyKey("seed-note", `${projectRecord.id}-${note}`)
      },
      body: JSON.stringify({ body: note })
    });

    if (![200, 201].includes(createdNote.response.status)) {
      throw new Error(`Unable to create note for ${project.name}. Status ${createdNote.response.status}`);
    }
  }

  return {
    id: projectRecord.id,
    name: project.name
  };
}

async function maybeUpgradePlan(config, token) {
  if (!config.upgradePlan) {
    return null;
  }

  const upgrade = await requestJson(`${config.gatewayBaseUrl}/billing/upgrade`, {
    method: "POST",
    headers: {
      ...bearer(token),
      "Idempotency-Key": idempotencyKey("seed-upgrade", `${config.tenantSlug}-${config.upgradePlan}`)
    },
    body: JSON.stringify({
      target_plan_code: config.upgradePlan
    })
  });

  if (![200, 202].includes(upgrade.response.status)) {
    throw new Error(`Unable to upgrade billing plan. Status ${upgrade.response.status}`);
  }

  return upgrade.body;
}

async function waitForGateway(config) {
  await waitFor("gateway health", async () => {
    const health = await requestJson(`${config.gatewayBaseUrl.replace(/\/api\/v1$/, "")}/health`, {
      method: "GET"
    });

    if (health.response.status !== 200) {
      throw new Error(`Gateway health returned ${health.response.status}`);
    }

    return health;
  }, { timeoutMs: 60_000, intervalMs: 1_000 });
}

async function main() {
  const config = parseArgs(process.argv.slice(2));
  console.log(`Seeding tenant '${config.tenantSlug}' through ${config.gatewayBaseUrl}`);

  await waitForGateway(config);
  const session = await ensureSession(config);
  const token = session.login.body.access_token;
  const userId = session.login.body.user.id;
  const tenantId = session.login.body.tenant.id;
  const labelsByName = await ensureLabels(config, token);

  const projectDefinitions = [
    {
      key: "onboarding",
      name: "Launch tenant onboarding",
      description: "Make company registration, owner provisioning, billing and usage initialization demo-ready.",
      priority: "HIGH",
      health: "ON_TRACK",
      status: "ACTIVE",
      dueDate: "2030-02-15",
      labels: ["Platform", "Customer Ops"],
      tasks: [
        { title: "Validate register-company contract", dueDate: "2030-02-05", done: true },
        { title: "Review onboarding completion copy", dueDate: "2030-02-08", done: false },
        { title: "Confirm audit events for tenant activation", dueDate: "2030-02-12", done: false }
      ],
      notes: ["Seeded as the main operations demo project."]
    },
    {
      key: "billing",
      name: "Reduce billing upgrade friction",
      description: "Exercise subscription upgrade, usage limit synchronization and commercial auditability.",
      priority: "MEDIUM",
      health: "AT_RISK",
      status: "ACTIVE",
      dueDate: "2030-03-01",
      labels: ["Billing"],
      tasks: [
        { title: "Run PRO upgrade happy path", dueDate: "2030-02-18", done: false },
        { title: "Verify usage limits after upgrade", dueDate: "2030-02-19", done: false }
      ],
      notes: ["Use this project to demo billing and usage coupling."]
    },
    {
      key: "audit",
      name: "Prepare audit export controls",
      description: "Validate audit trail filters, cursor pagination and sensitive operational events.",
      priority: "URGENT",
      health: "BLOCKED",
      status: "PAUSED",
      dueDate: "2030-03-10",
      labels: ["Security", "Platform"],
      tasks: [
        { title: "Review audit facets for noisy actions", dueDate: "2030-02-22", done: true },
        { title: "Document export approval workflow", dueDate: "2030-03-02", done: false }
      ],
      notes: ["Paused until export permissions are finalized."]
    }
  ];

  const projects = [];
  for (const project of projectDefinitions) {
    projects.push(await ensureProject(config, token, userId, labelsByName, project));
  }

  const upgrade = await maybeUpgradePlan(config, token);

  const dashboard = await requestJson(`${config.gatewayBaseUrl}/dashboard/summary`, {
    method: "GET",
    headers: bearer(token)
  });
  if (dashboard.response.status !== 200) {
    throw new Error(`Dashboard summary check failed with ${dashboard.response.status}`);
  }

  const summary = {
    tenant: {
      id: tenantId,
      slug: config.tenantSlug,
      name: session.login.body.tenant.name
    },
    owner: {
      email: config.ownerEmail
    },
    createdTenant: session.createdTenant,
    projects,
    upgradePlan: config.upgradePlan || null,
    upgraded: Boolean(upgrade),
    urls: {
      webLogin: "http://localhost:3000/auth/login",
      dashboard: "http://localhost:3000/dashboard",
      projects: "http://localhost:3000/projects",
      usage: "http://localhost:3000/usage",
      audit: "http://localhost:3000/audit"
    },
    commands: {
      loginWorkspace: config.tenantSlug,
      loginEmail: config.ownerEmail
    }
  };

  const outputPath = join(repoRoot, ".tmp", "dev-seed.json");
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(summary, null, 2)}\n`);

  console.log(`Seed complete. Summary written to ${outputPath}`);
  console.log(`Login: workspace=${config.tenantSlug} email=${config.ownerEmail} password=${config.ownerPassword}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
