"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { addProjectMember, archiveProject, createProjectNote, createProjectTask, restoreProject, updateProject, updateProjectTask } from "../api/projects.api";

export function useProjectActions(projectId: string) {
  const queryClient = useQueryClient();

  const invalidateProjectData = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["projects"] }),
      queryClient.invalidateQueries({ queryKey: ["projects", "detail", projectId] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["usage"] }),
      queryClient.invalidateQueries({ queryKey: ["audit-logs"] })
    ]);
  };

  return {
    updateProject: useMutation({
      mutationFn: (input: Parameters<typeof updateProject>[1]) => updateProject(projectId, input),
      onSuccess: invalidateProjectData
    }),
    archiveProject: useMutation({
      mutationFn: () => archiveProject(projectId),
      onSuccess: invalidateProjectData
    }),
    restoreProject: useMutation({
      mutationFn: () => restoreProject(projectId),
      onSuccess: invalidateProjectData
    }),
    createTask: useMutation({
      mutationFn: (input: Parameters<typeof createProjectTask>[1]) => createProjectTask(projectId, input),
      onSuccess: invalidateProjectData
    }),
    updateTask: useMutation({
      mutationFn: ({ taskId, input }: { taskId: string; input: Parameters<typeof updateProjectTask>[2] }) => updateProjectTask(projectId, taskId, input),
      onSuccess: invalidateProjectData
    }),
    createNote: useMutation({
      mutationFn: (input: Parameters<typeof createProjectNote>[1]) => createProjectNote(projectId, input),
      onSuccess: invalidateProjectData
    }),
    addMember: useMutation({
      mutationFn: (input: Parameters<typeof addProjectMember>[1]) => addProjectMember(projectId, input),
      onSuccess: invalidateProjectData
    })
  };
}
