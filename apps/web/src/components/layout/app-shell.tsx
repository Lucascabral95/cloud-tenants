"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Spinner } from "@/components/ui/spinner";
import { useSessionStore } from "@/shared/store/session.store";
import { useUiStore } from "@/shared/store/ui.store";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  const router = useRouter();
  const status = useSessionStore((state) => state.status);
  const isDesktopSidebarCollapsed = useUiStore((state) => state.isDesktopSidebarCollapsed);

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
    <div
      className="min-h-screen bg-[#f7f7f4] text-ink lg:grid lg:transition-[grid-template-columns] lg:duration-300"
      style={{
        gridTemplateColumns: isDesktopSidebarCollapsed ? "88px minmax(0, 1fr)" : "280px minmax(0, 1fr)"
      }}
    >
      <Sidebar />
      <div className="min-w-0">
        <Topbar />
        <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-5 sm:px-6 sm:py-7 xl:px-8">{children}</main>
      </div>
    </div>
  );
}
