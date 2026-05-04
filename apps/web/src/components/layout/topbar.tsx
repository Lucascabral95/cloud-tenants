"use client";

import type { SVGProps } from "react";
import { Badge } from "@/components/ui/badge";
import { useSessionStore } from "@/shared/store/session.store";
import { useUiStore } from "@/shared/store/ui.store";

export function Topbar() {
  const session = useSessionStore((state) => state.session);
  const openMobileSidebar = useUiStore((state) => state.openMobileSidebar);

  return (
    <header className="sticky top-0 z-20 border-b border-[#d8d6cf] bg-[#fdfdfb]">
      <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 xl:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            aria-label="Open navigation"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#d8d6cf] bg-white text-[#21384f] transition hover:border-[#21384f] lg:hidden"
            onClick={openMobileSidebar}
            type="button"
          >
            <MenuIcon className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[#10283f]">{session?.tenant.name ?? "Workspace"}</p>
            <p className="truncate text-xs text-[#5b6773]">{session?.user.email ?? "No active session"}</p>
          </div>
        </div>

        <div className="hidden items-center gap-3 sm:flex">
          <Badge tone={session?.source === "demo" ? "amber" : "teal"}>{session?.source === "demo" ? "Demo mode" : "Live session"}</Badge>
          <div className="border-l border-[#d8d6cf] pl-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#5b6773]">
            {session?.roles.join(", ") ?? "No roles"}
          </div>
        </div>
      </div>
    </header>
  );
}

function MenuIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" {...props}>
      <path d="M4 7h16" strokeLinecap="round" />
      <path d="M4 12h16" strokeLinecap="round" />
      <path d="M4 17h16" strokeLinecap="round" />
    </svg>
  );
}
