import { apiFetch } from "@/shared/api/client";
import type { Project } from "@/shared/api/demo-data";

export type ProjectsResponse = {
  items: Project[];
};

export async function listProjects() {
  return apiFetch<ProjectsResponse>("/api/projects");
}

export async function createProject(input: { name: string }) {
  return apiFetch<Project>("/api/projects", {
    method: "POST",
    body: JSON.stringify(input)
  });
}
