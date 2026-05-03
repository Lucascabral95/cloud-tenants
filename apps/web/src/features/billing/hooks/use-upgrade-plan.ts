"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getErrorMessage } from "@/shared/api/errors";
import { upgradePlan, type PlanCode } from "../api/billing.api";

export function useUpgradePlan() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: upgradePlan,
    onMutate: () => setError(null),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["usage"] });
      await queryClient.invalidateQueries({ queryKey: ["tenant"] });
    },
    onError: (mutationError) => setError(getErrorMessage(mutationError))
  });

  return {
    error,
    isSubmitting: mutation.isPending,
    isSuccess: mutation.isSuccess,
    upgradeTo: (target_plan_code: PlanCode) => mutation.mutate({ target_plan_code })
  };
}
