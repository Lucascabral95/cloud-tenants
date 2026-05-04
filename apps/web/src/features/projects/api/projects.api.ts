import { apiFetch } from "@/shared/api/client";

type RequestOptions = {
  signal?: AbortSignal;
};

export type ProjectStatus = "ACTIVE" | "PAUSED" | "COMPLETED" | "ARCHIVED";
export type ProjectPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type ProjectHealth = "ON_TRACK" | "AT_RISK" | "BLOCKED";
export type ProjectTaskStatus = "TODO" | "DONE";

export type ProjectLabel = {
  id: string;
  name: string;
  color: string;
  created_at?: string;
};

export type ProjectTaskCounts = {
  total: number;
  done: number;
};

export type Project = {
  id: string;
  tenant_id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  priority: ProjectPriority;
  health: ProjectHealth;
  due_date?: string | null;
  owner_user_id?: string | null;
  created_by: string;
  archived_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
  labels: ProjectLabel[];
  task_counts?: ProjectTaskCounts;
};

export type ProjectTask = {
  id: string;
  project_id: string;
  title: string;
  status: ProjectTaskStatus;
  assignee_user_id?: string | null;
  due_date?: string | null;
  position: number;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type ProjectNote = {
  id: string;
  project_id: string;
  body: string;
  created_by: string;
  created_at: string;
  updated_at?: string;
};

export type ProjectMember = {
  project_id: string;
  user_id: string;
  role: "OWNER" | "CONTRIBUTOR" | "VIEWER";
  added_at: string;
};

export type ProjectActivity = {
  id: string;
  project_id: string;
  actor_user_id?: string | null;
  action: string;
  metadata?: Record<string, unknown>;
  occurred_at: string;
};

export type ProjectDetail = {
  project: Project;
  tasks: ProjectTask[];
  notes: ProjectNote[];
  members: ProjectMember[];
  activity: ProjectActivity[];
};

export type ProjectStats = {
  total: number;
  active: number;
  completed: number;
  archived: number;
  at_risk: number;
  blocked: number;
  overdue: number;
};

export type ProjectFilters = {
  search?: string;
  status?: ProjectStatus | "ALL";
  priority?: ProjectPriority | "ALL";
  label?: string;
  owner?: string;
  sort?: "updated_desc" | "created_desc" | "due_asc" | "priority_desc" | "name_asc";
};

export type ProjectsResponse = {
  items: Project[];
  stats: ProjectStats;
};

export type ProjectLabelsResponse = {
  items: ProjectLabel[];
};

export type CreateProjectInput = {
  name: string;
  description?: string;
  priority?: ProjectPriority;
  due_date?: string;
  owner_user_id?: string;
  labels?: string[];
};

export type UpdateProjectInput = Partial<{
  name: string;
  description: string;
  status: ProjectStatus;
  priority: ProjectPriority;
  health: ProjectHealth;
  due_date: string;
  owner_user_id: string;
  labels: string[];
}>;

export function listProjects(filters?: ProjectFilters, options?: RequestOptions) {
  const searchParams = new URLSearchParams();

  if (filters?.search) {
    searchParams.set("search", filters.search);
  }
  if (filters?.status && filters.status !== "ALL") {
    searchParams.set("status", filters.status);
  }
  if (filters?.priority && filters.priority !== "ALL") {
    searchParams.set("priority", filters.priority);
  }
  if (filters?.label) {
    searchParams.set("label", filters.label);
  }
  if (filters?.owner) {
    searchParams.set("owner", filters.owner);
  }
  if (filters?.sort) {
    searchParams.set("sort", filters.sort);
  }

  const query = searchParams.toString();
  return apiFetch<ProjectsResponse>(`/api/projects${query ? `?${query}` : ""}`, {
    signal: options?.signal
  });
}

export function getProject(projectId: string, options?: RequestOptions) {
  return apiFetch<ProjectDetail>(`/api/projects/${projectId}`, {
    signal: options?.signal
  });
}

export function createProject(input: CreateProjectInput) {
  return apiFetch<Project>("/api/projects", {
    method: "POST",
    body: JSON.stringify(cleanPayload(input))
  });
}

export function updateProject(projectId: string, input: UpdateProjectInput) {
  return apiFetch<Project>(`/api/projects/${projectId}`, {
    method: "PATCH",
    body: JSON.stringify(cleanPayload(input))
  });
}

export function archiveProject(projectId: string) {
  return apiFetch<Project>(`/api/projects/${projectId}/archive`, {
    method: "POST"
  });
}

export function restoreProject(projectId: string) {
  return apiFetch<Project>(`/api/projects/${projectId}/restore`, {
    method: "POST"
  });
}

export function listProjectLabels(options?: RequestOptions) {
  return apiFetch<ProjectLabelsResponse>("/api/projects/labels", {
    signal: options?.signal
  });
}

export function createProjectTask(projectId: string, input: { title: string; assignee_user_id?: string; due_date?: string }) {
  return apiFetch<ProjectTask>(`/api/projects/${projectId}/tasks`, {
    method: "POST",
    body: JSON.stringify(cleanPayload(input))
  });
}

export function updateProjectTask(projectId: string, taskId: string, input: Partial<Pick<ProjectTask, "title" | "status" | "assignee_user_id" | "due_date" | "position">>) {
  return apiFetch<ProjectTask>(`/api/projects/${projectId}/tasks/${taskId}`, {
    method: "PATCH",
    body: JSON.stringify(cleanPayload(input))
  });
}

export function createProjectNote(projectId: string, input: { body: string }) {
  return apiFetch<ProjectNote>(`/api/projects/${projectId}/notes`, {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function addProjectMember(projectId: string, input: { user_id: string; role: ProjectMember["role"] }) {
  return apiFetch<ProjectMember>(`/api/projects/${projectId}/members`, {
    method: "POST",
    body: JSON.stringify(input)
  });
}

function cleanPayload<T extends Record<string, unknown>>(input: T) {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== "" && value !== undefined));
}
