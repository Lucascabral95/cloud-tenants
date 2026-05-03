"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Spinner } from "@/components/ui/spinner";
import { useSessionStore } from "@/shared/store/session.store";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  const router = useRouter();
  const status = useSessionStore((state) => state.status);

  useEffect(() => {
    if (status === "anonymous") {
      router.replace("/auth/login");
    }
  }, [router, status]);

  if (status === "idle" || status === "loading") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-cloud">
        <Spinner className="h-6 w-6" />
      </main>
    );
  }

  return (
    <div className="grid min-h-screen bg-cloud text-ink lg:grid-cols-[240px_1fr]">
      <Sidebar />
      <div className="min-w-0">
        <Topbar />
        <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 py-6">{children}</main>
      </div>
    </div>
  );
}
