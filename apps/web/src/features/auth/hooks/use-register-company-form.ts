"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { registerCompany } from "@/features/auth/api/auth.api";
import { registerCompanySchema, type RegisterCompanyFormValues } from "@/features/auth/schemas/auth.schemas";
import { getErrorMessage } from "@/shared/api/errors";
import { createZodResolver } from "@/shared/utils/zod-form";

export function useRegisterCompanyForm() {
  const router = useRouter();

  const form = useForm<RegisterCompanyFormValues>({
    resolver: createZodResolver(registerCompanySchema),
    defaultValues: {
      company_name: "",
      tenant_slug: "",
      owner_email: "",
      owner_full_name: "",
      owner_password: "",
      initial_plan_code: "FREE"
    }
  });

  const mutation = useMutation({
    mutationFn: registerCompany,
    onSuccess: (response) => {
      form.reset();
      router.replace(`/auth/register/status?saga_id=${response.saga_id}`);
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
    isSuccess: mutation.isSuccess,
    onSubmit: form.handleSubmit((values) =>
      mutation.mutate({
        ...values,
        initial_plan_code: "FREE"
      })
    )
  };
}
