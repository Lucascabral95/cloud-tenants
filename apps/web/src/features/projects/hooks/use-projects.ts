"use client";

import { useQuery } from "@tanstack/react-query";
import { getProject, listProjectLabels, listProjects, type ProjectFilters } from "../api/projects.api";

export function useProjects(filters?: ProjectFilters) {
  return useQuery({
    queryKey: ["projects", filters],
    queryFn: () => listProjects(filters)
  });
}

export function useProject(projectId: string | null) {
  return useQuery({
    queryKey: ["projects", "detail", projectId],
    queryFn: () => getProject(projectId as string),
    enabled: Boolean(projectId)
  });
}

export function useProjectLabels() {
  return useQuery({
    queryKey: ["projects", "labels"],
    queryFn: listProjectLabels
  });
}
