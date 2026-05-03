"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/api/auth.api";
import { useSessionStore } from "@/shared/store/session.store";

export function Topbar() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useSessionStore((state) => state.session);
  const clearSession = useSessionStore((state) => state.clearSession);

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSettled: async () => {
      clearSession();
      await queryClient.clear();
      router.replace("/auth/login");
    }
  });

  return (
    <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-5">
      <div>
        <p className="text-sm font-medium text-ink">{session?.tenant.name ?? "Workspace"}</p>
        <p className="text-xs text-slate-500">{session?.user.email ?? "No active session"}</p>
      </div>
      <Button variant="secondary" onClick={() => logoutMutation.mutate()} isLoading={logoutMutation.isPending}>
        Sign out
      </Button>
    </header>
  );
}
