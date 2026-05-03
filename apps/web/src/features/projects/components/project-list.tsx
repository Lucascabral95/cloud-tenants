"use client";

import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { formatDateTime } from "@/shared/utils/format";
import { useProjects } from "../hooks/use-projects";

export function ProjectList() {
  const projectsQuery = useProjects();

  if (projectsQuery.isLoading) {
    return (
      <div className="flex min-h-40 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const projects = projectsQuery.data?.items ?? [];

  if (projects.length === 0) {
    return <EmptyState title="No projects yet" description="Create the first project for this workspace." />;
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200">
      <table className="w-full border-collapse bg-white text-sm">
        <thead className="bg-slate-50 text-left text-slate-500">
          <tr>
            <th className="px-4 py-3 font-medium">Name</th>
            <th className="px-4 py-3 font-medium">Status</th>
            <th className="px-4 py-3 font-medium">Created</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {projects.map((project) => (
            <tr key={project.id}>
              <td className="px-4 py-3 font-medium text-ink">{project.name}</td>
              <td className="px-4 py-3">
                <Badge tone={project.status === "ACTIVE" ? "teal" : "slate"}>{project.status}</Badge>
              </td>
              <td className="px-4 py-3 text-slate-600">{formatDateTime(project.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
