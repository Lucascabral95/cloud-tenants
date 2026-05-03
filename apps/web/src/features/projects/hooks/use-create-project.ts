"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { createProject } from "../api/projects.api";
import { createProjectSchema, type CreateProjectFormValues } from "../schemas/project.schemas";
import { getErrorMessage } from "@/shared/api/errors";
import { createZodResolver } from "@/shared/utils/zod-form";

export function useCreateProject() {
  const queryClient = useQueryClient();
  const form = useForm<CreateProjectFormValues>({
    resolver: createZodResolver(createProjectSchema),
    defaultValues: {
      name: ""
    }
  });

  const mutation = useMutation({
    mutationFn: createProject,
    onSuccess: async () => {
      form.reset();
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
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
    onSubmit: form.handleSubmit((values) => mutation.mutate(values))
  };
}
