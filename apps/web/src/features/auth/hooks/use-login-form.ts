"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { login } from "@/features/auth/api/auth.api";
import { loginSchema, type LoginFormValues } from "@/features/auth/schemas/auth.schemas";
import { getErrorMessage } from "@/shared/api/errors";
import { useSessionStore } from "@/shared/store/session.store";
import { createZodResolver } from "@/shared/utils/zod-form";

export function useLoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const setSession = useSessionStore((state) => state.setSession);

  const form = useForm<LoginFormValues>({
    resolver: createZodResolver(loginSchema),
    defaultValues: {
      email: "owner@acme.test",
      password: "CloudTenants123",
      tenant_slug: "acme"
    }
  });

  const mutation = useMutation({
    mutationFn: login,
    onSuccess: async (session) => {
      setSession(session);
      queryClient.setQueryData(["session"], session);
      router.replace("/dashboard");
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
