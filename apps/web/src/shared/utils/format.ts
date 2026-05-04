export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

export function formatPercent(current: number, limit: number) {
  if (limit <= 0) {
    return 0;
  }

  return Math.min(Math.round((current / limit) * 100), 100);
}

export function formatMonthPeriod(value: string) {
  const [year, month] = value.split("-");
  if (!year || !month) {
    return value;
  }

  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric"
  }).format(new Date(Date.UTC(Number(year), Number(month) - 1, 1)));
}

export function formatInteger(value: number) {
  return new Intl.NumberFormat("en").format(value);
}

export function formatCurrency(valueInCents: number, currency = "USD") {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    maximumFractionDigits: 0
  }).format(valueInCents / 100);
}

type UsageEventPresentation = {
  title: string;
  detail: string;
  action: string;
  surface: string;
};

export function formatUsageEventSource(source: string): UsageEventPresentation {
  const match = source.match(/^(GET|POST|PATCH|PUT|DELETE)\s+(.+)$/i);
  if (!match) {
    return {
      title: normalizeEventLabel(source),
      detail: "Internal system activity",
      action: "Processed",
      surface: "Platform"
    };
  }

  const method = match[1].toUpperCase();
  const path = match[2];

  if (path === "/api/v1/dashboard/summary") {
    return {
      title: "Dashboard summary loaded",
      detail: "Workspace health, metrics and alerts",
      action: "Viewed",
      surface: "Dashboard"
    };
  }

  if (path === "/api/v1/projects") {
    return {
      title: method === "POST" ? "Project created" : "Projects list loaded",
      detail: method === "POST" ? "New project entered the workspace" : "Operations hub project feed",
      action: method === "POST" ? "Created" : "Viewed",
      surface: "Projects"
    };
  }

  if (path === "/api/v1/projects/labels") {
    return {
      title: "Project labels loaded",
      detail: "Label catalog for project workflows",
      action: "Viewed",
      surface: "Projects"
    };
  }

  if (path.startsWith("/api/v1/projects/")) {
    if (path.endsWith("/archive")) {
      return {
        title: "Project archived",
        detail: "Project removed from active capacity",
        action: "Archived",
        surface: "Projects"
      };
    }

    if (path.endsWith("/restore")) {
      return {
        title: "Project restored",
        detail: "Project returned to active capacity",
        action: "Restored",
        surface: "Projects"
      };
    }

    if (path.includes("/tasks/") || path.endsWith("/tasks")) {
      return {
        title: "Project task updated",
        detail: "Checklist activity inside project delivery",
        action: method === "POST" ? "Created" : "Updated",
        surface: "Projects"
      };
    }

    if (path.endsWith("/notes")) {
      return {
        title: "Project note added",
        detail: "Internal note recorded for the project",
        action: "Created",
        surface: "Projects"
      };
    }

    if (path.endsWith("/members")) {
      return {
        title: "Project member updated",
        detail: "Project access or ownership changed",
        action: "Updated",
        surface: "Projects"
      };
    }

    return {
      title: method === "PATCH" ? "Project updated" : "Project detail opened",
      detail: method === "PATCH" ? "Project metadata or status changed" : "Project detail view loaded",
      action: method === "PATCH" ? "Updated" : "Viewed",
      surface: "Projects"
    };
  }

  if (path === "/api/v1/audit/logs") {
    return {
      title: "Audit logs loaded",
      detail: "Critical actions and compliance events",
      action: "Viewed",
      surface: "Audit"
    };
  }

  return {
    title: normalizeEventLabel(path),
    detail: path,
    action: mapMethodToAction(method),
    surface: "Platform"
  };
}

function mapMethodToAction(method: string) {
  switch (method) {
    case "GET":
      return "Viewed";
    case "POST":
      return "Created";
    case "PATCH":
    case "PUT":
      return "Updated";
    case "DELETE":
      return "Deleted";
    default:
      return "Processed";
  }
}

function normalizeEventLabel(value: string) {
  return value
    .replace(/^\/api\/v1\//, "")
    .replaceAll("/", " ")
    .replaceAll("-", " ")
    .replaceAll("_", " ")
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    .trim();
}
