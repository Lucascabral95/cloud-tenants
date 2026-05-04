"use client";

import { useQuery } from "@tanstack/react-query";
import { getProject, listProjectLabels, listProjects, type ProjectFilters } from "../api/projects.api";

export function useProjects(filters?: ProjectFilters) {
  return useQuery({
    queryKey: ["projects", filters],
    queryFn: ({ signal }) => listProjects(filters, { signal }),
    staleTime: 20_000
  });
}

export function useProject(projectId: string | null) {
  return useQuery({
    queryKey: ["projects", "detail", projectId],
    queryFn: ({ signal }) => getProject(projectId as string, { signal }),
    enabled: Boolean(projectId),
    staleTime: 20_000
  });
}

export function useProjectLabels() {
  return useQuery({
    queryKey: ["projects", "labels"],
    queryFn: ({ signal }) => listProjectLabels({ signal }),
    staleTime: 300_000
  });
}
