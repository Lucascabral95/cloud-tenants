"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactElement, SVGProps } from "react";
import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/api/auth.api";
import { useSessionStore } from "@/shared/store/session.store";
import { useUiStore } from "@/shared/store/ui.store";
import { cn } from "@/shared/utils/cn";

type NavigationItem = {
  label: string;
  href: string;
  icon: (props: SVGProps<SVGSVGElement>) => ReactElement;
};

const navigationItems: NavigationItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: GridIcon },
  { label: "Projects", href: "/projects", icon: LayersIcon },
  { label: "Usage", href: "/usage", icon: PulseIcon },
  { label: "Billing", href: "/billing", icon: WalletIcon },
  { label: "Audit", href: "/audit", icon: ShieldIcon }
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useSessionStore((state) => state.session);
  const clearSession = useSessionStore((state) => state.clearSession);
  const isDesktopSidebarCollapsed = useUiStore((state) => state.isDesktopSidebarCollapsed);
  const isMobileSidebarOpen = useUiStore((state) => state.isMobileSidebarOpen);
  const toggleDesktopSidebar = useUiStore((state) => state.toggleDesktopSidebar);
  const closeMobileSidebar = useUiStore((state) => state.closeMobileSidebar);

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSettled: async () => {
      clearSession();
      closeMobileSidebar();
      await queryClient.clear();
      router.replace("/auth/login");
    }
  });

  return (
    <>
      <div
        aria-hidden="true"
        className={cn(
          "fixed inset-0 z-30 bg-[#10283f]/28 transition-opacity duration-200 lg:hidden",
          isMobileSidebarOpen ? "opacity-100" : "pointer-events-none opacity-0"
        )}
        onClick={closeMobileSidebar}
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex h-screen w-[288px] flex-col border-r border-[#d8d6cf] bg-[#fdfdfb] px-4 py-4 shadow-[0_18px_36px_rgba(16,40,63,0.12)] transition-transform duration-300 lg:sticky lg:top-0 lg:z-auto lg:w-auto lg:translate-x-0 lg:shadow-none",
          isMobileSidebarOpen ? "translate-x-0" : "-translate-x-full",
          isDesktopSidebarCollapsed ? "lg:px-3" : "lg:px-4"
        )}
      >
        <div className="flex items-center justify-between gap-3 px-2">
          <div className={cn("min-w-0", isDesktopSidebarCollapsed && "lg:hidden")}>
            <p className="text-lg font-black tracking-tight text-[#10283f]">CloudTenants</p>
            <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6a7480]">Operations console</p>
          </div>
          <button
            aria-label={isDesktopSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden h-9 w-9 items-center justify-center rounded-md border border-[#d8d6cf] bg-white text-[#21384f] transition hover:border-[#21384f] hover:bg-[#f7f7f4] lg:inline-flex"
            onClick={toggleDesktopSidebar}
            type="button"
          >
            <PanelToggleIcon collapsed={isDesktopSidebarCollapsed} />
          </button>
          <button
            aria-label="Close navigation"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#d8d6cf] bg-white text-[#21384f] transition hover:border-[#21384f] lg:hidden"
            onClick={closeMobileSidebar}
            type="button"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div
          className={cn(
            "mt-8 border-y border-[#d8d6cf] bg-[#f7f7f4] px-2 py-4 text-[#10283f]",
            isDesktopSidebarCollapsed && "lg:px-2 lg:py-3"
          )}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-md border border-[#d8d6cf] bg-white">
              <TenantOrb />
            </div>
            <div className={cn("min-w-0", isDesktopSidebarCollapsed && "lg:hidden")}>
              <p className="truncate text-sm font-bold">{session?.tenant.name ?? "Workspace"}</p>
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6a7480]">{session?.tenant.status ?? "ACTIVE"}</p>
            </div>
          </div>
        </div>

        <nav className="mt-6 flex flex-1 flex-col gap-1">
          {navigationItems.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                aria-label={item.label}
                className={cn(
                  "group flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-bold transition",
                  isActive
                    ? "bg-[#21384f] text-white"
                    : "text-[#42515f] hover:bg-[#f0eee8] hover:text-[#10283f]",
                  isDesktopSidebarCollapsed && "lg:justify-center lg:px-0"
                )}
                href={item.href}
                onClick={closeMobileSidebar}
                title={isDesktopSidebarCollapsed ? item.label : undefined}
              >
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition",
                    isActive
                      ? "border-white/20 bg-white/12 text-white"
                      : "border-[#d8d6cf] bg-white text-[#5b6773] group-hover:border-[#c3bfb4] group-hover:text-[#21384f]"
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className={cn("truncate", isDesktopSidebarCollapsed && "lg:hidden")}>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 border-t border-[#d8d6cf] pt-4">
          <div className={cn("mb-3 px-2", isDesktopSidebarCollapsed && "lg:hidden")}>
            <p className="truncate text-sm font-bold text-[#10283f]">{session?.user.full_name ?? "Workspace owner"}</p>
            <p className="truncate text-xs text-[#6a7480]">{session?.user.email ?? "No active session"}</p>
          </div>
          <Button
            className={cn("w-full justify-start", isDesktopSidebarCollapsed && "lg:justify-center lg:px-0")}
            variant="secondary"
            onClick={() => logoutMutation.mutate()}
            isLoading={logoutMutation.isPending}
            title={isDesktopSidebarCollapsed ? "Sign out" : undefined}
          >
            <span className="flex h-5 w-5 items-center justify-center">
              <LogoutIcon className="h-4 w-4" />
            </span>
            <span className={cn("ml-2", isDesktopSidebarCollapsed && "lg:hidden")}>Sign out</span>
          </Button>
        </div>
      </aside>
    </>
  );
}

function GridIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" {...props}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </svg>
  );
}

function LayersIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" {...props}>
      <path d="m12 3 9 4.5-9 4.5L3 7.5 12 3Z" />
      <path d="m3 12 9 4.5 9-4.5" />
      <path d="m3 16.5 9 4.5 9-4.5" />
    </svg>
  );
}

function PulseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" {...props}>
      <path d="M3 12h4l2.5-5 4 10 2.5-5H21" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function WalletIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" {...props}>
      <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h10A2.5 2.5 0 0 1 19 7.5v9A2.5 2.5 0 0 1 16.5 19h-10A2.5 2.5 0 0 1 4 16.5v-9Z" />
      <path d="M4 9h16" />
      <circle cx="16.5" cy="14" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ShieldIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" {...props}>
      <path d="M12 3 5 6v6c0 4.5 2.7 7.8 7 9 4.3-1.2 7-4.5 7-9V6l-7-3Z" />
      <path d="m9.5 12 1.7 1.7 3.3-3.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LogoutIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" {...props}>
      <path d="M10 17v1a2 2 0 0 0 2 2h6" strokeLinecap="round" />
      <path d="M10 7V6a2 2 0 0 1 2-2h6" strokeLinecap="round" />
      <path d="M14 12H3" strokeLinecap="round" />
      <path d="m6.5 8.5-3.5 3.5 3.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CloseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" {...props}>
      <path d="m6 6 12 12" strokeLinecap="round" />
      <path d="M18 6 6 18" strokeLinecap="round" />
    </svg>
  );
}

function PanelToggleIcon({ collapsed }: { collapsed: boolean }) {
  return collapsed ? (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
      <rect x="3.5" y="4" width="17" height="16" rx="2" />
      <path d="M9 4v16" />
      <path d="m12 12 4-3v6l-4-3Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
      <rect x="3.5" y="4" width="17" height="16" rx="2" />
      <path d="M15 4v16" />
      <path d="m12 12-4-3v6l4-3Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function TenantOrb() {
  return (
    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="9" fill="#f5a623" />
      <path d="M8 12.5 10.5 15 16 9.5" stroke="#10283f" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
  );
}
