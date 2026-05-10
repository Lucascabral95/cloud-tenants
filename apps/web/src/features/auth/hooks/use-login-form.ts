"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { getSession, login } from "@/features/auth/api/auth.api";
import { loginSchema, type LoginFormValues } from "@/features/auth/schemas/auth.schemas";
import { getErrorMessage } from "@/shared/api/errors";
import { useSessionStore } from "@/shared/store/session.store";
import { createZodResolver } from "@/shared/utils/zod-form";

export function useLoginForm() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const setSession = useSessionStore((state) => state.setSession);

  const form = useForm<LoginFormValues>({
    resolver: createZodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      tenant_slug: ""
    }
  });

  const mutation = useMutation({
    mutationFn: login,
    onSuccess: async () => {
      const session = await getSession();
      if (!session) {
        form.setError("root", {
          type: "server",
          message: "Login succeeded, but the session cookie was not persisted. Retry and verify cookies are enabled."
        });
        return;
      }

      setSession(session);
      queryClient.setQueryData(["session"], session);

      const nextPath = normalizeNextPath(searchParams.get("next"));
      window.location.assign(nextPath);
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

function normalizeNextPath(nextPath: string | null) {
  if (!nextPath || !nextPath.startsWith("/")) {
    return "/dashboard";
  }

  if (nextPath.startsWith("//")) {
    return "/dashboard";
  }

  return nextPath;
}
