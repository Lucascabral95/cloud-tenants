"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { createProject, type CreateProjectInput } from "../api/projects.api";
import { createProjectSchema, type CreateProjectFormValues } from "../schemas/project.schemas";
import { getErrorMessage } from "@/shared/api/errors";
import { createZodResolver } from "@/shared/utils/zod-form";

export function useCreateProject() {
  const queryClient = useQueryClient();
  const form = useForm<CreateProjectFormValues>({
    resolver: createZodResolver(createProjectSchema),
    defaultValues: {
      name: "",
      description: "",
      priority: "MEDIUM",
      due_date: "",
      owner_user_id: "",
      labels: []
    }
  });

  const mutation = useMutation({
    mutationFn: createProject,
    onSuccess: async () => {
      form.reset();
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
      await queryClient.invalidateQueries({ queryKey: ["usage"] });
      await queryClient.invalidateQueries({ queryKey: ["audit-logs"] });
    },
    onError: (error) => {
      form.setError("root", {
        type: "server",
        message: getErrorMessage(error)
      });
    }
  });

  return {
    form,
    isSubmitting: mutation.isPending,
    onSubmit: form.handleSubmit((values) => mutation.mutate(toCreateProjectInput(values)))
  };
}

function toCreateProjectInput(values: CreateProjectFormValues): CreateProjectInput {
  return {
    ...values,
    description: values.description || undefined,
    due_date: values.due_date || undefined,
    owner_user_id: values.owner_user_id || undefined,
    labels: values.labels?.filter(Boolean)
  };
}
