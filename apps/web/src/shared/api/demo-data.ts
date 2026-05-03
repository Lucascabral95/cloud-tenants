import type { Session } from "@/features/auth/types";

export const demoAccessToken = "demo.cloudtenants.access-token";

export type Project = {
  id: string;
  tenant_id: string;
  name: string;
  status: "ACTIVE" | "ARCHIVED";
  created_at: string;
};

export type UsageMetric = {
  metric: string;
  current_usage: number;
  limit: number;
};

export type UsageSummary = {
  tenant_id: string;
  period: string;
  metrics: UsageMetric[];
};

export type AuditLog = {
  id: string;
  tenant_id: string;
  actor_user_id?: string;
  action: string;
  entity_type?: string;
  entity_id?: string;
  metadata?: Record<string, unknown>;
  correlation_id?: string;
  trace_id?: string;
  created_at: string;
};

export const demoSession: Session = {
  source: "demo",
  user: {
    id: "00000000-0000-4000-8000-000000000001",
    email: "owner@acme.test",
    full_name: "Acme Owner"
  },
  tenant: {
    id: "00000000-0000-4000-8000-000000000010",
    slug: "acme",
    name: "Acme Workspace",
    status: "ACTIVE"
  },
  roles: ["OWNER", "BILLING_MANAGER"]
};

let demoProjects: Project[] = [
  {
    id: "00000000-0000-4000-8000-000000000101",
    tenant_id: demoSession.tenant.id,
    name: "Customer portal",
    status: "ACTIVE",
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString()
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
    tenant_id: demoSession.tenant.id,
    name: "Billing migration",
    status: "ACTIVE",
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 20).toISOString()
  }
];

export function listDemoProjects() {
  return [...demoProjects];
}

export function createDemoProject(name: string) {
  if (demoProjects.length >= 3) {
    return {
      error: {
        code: "PLAN_LIMIT_EXCEEDED",
        message: "The FREE plan allows up to 3 active projects.",
        correlation_id: "demo"
      }
    };
  }

  const project: Project = {
    id: crypto.randomUUID(),
    tenant_id: demoSession.tenant.id,
    name,
    status: "ACTIVE",
    created_at: new Date().toISOString()
  };

  demoProjects = [project, ...demoProjects];
  return { project };
}

export function getDemoUsage(): UsageSummary {
  return {
    tenant_id: demoSession.tenant.id,
    period: new Date().toISOString().slice(0, 7),
    metrics: [
      { metric: "projects", current_usage: demoProjects.length, limit: 3 },
      { metric: "users", current_usage: 1, limit: 3 },
      { metric: "monthly_requests", current_usage: 640, limit: 1000 }
    ]
  };
}

export function getDemoAuditLogs(): AuditLog[] {
  return [
    {
      id: "00000000-0000-4000-8000-000000000201",
      tenant_id: demoSession.tenant.id,
      actor_user_id: demoSession.user.id,
      action: "TENANT_ACTIVATED",
      entity_type: "tenant",
      entity_id: demoSession.tenant.id,
      correlation_id: "demo",
      trace_id: "demo",
      created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString()
    },
    {
      id: "00000000-0000-4000-8000-000000000202",
      tenant_id: demoSession.tenant.id,
      actor_user_id: demoSession.user.id,
      action: "PROJECT_CREATED",
      entity_type: "project",
      entity_id: demoProjects[0]?.id,
      correlation_id: "demo",
      trace_id: "demo",
      created_at: new Date(Date.now() - 1000 * 60 * 45).toISOString()
    }
  ];
}
