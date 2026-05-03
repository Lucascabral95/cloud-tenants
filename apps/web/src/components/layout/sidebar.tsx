"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/shared/utils/cn";

const navigationItems = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Projects", href: "/projects" },
  { label: "Usage", href: "/usage" },
  { label: "Billing", href: "/billing" },
  { label: "Audit", href: "/audit" }
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden min-h-screen border-r border-slate-200 bg-white px-4 py-5 lg:block">
      <div className="mb-7 px-2">
        <p className="text-sm font-semibold text-teal">CloudTenants</p>
        <p className="mt-1 text-xs text-slate-500">Operations console</p>
      </div>
      <nav className="flex flex-col gap-1">
        {navigationItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              className={cn(
                "rounded-md px-3 py-2 text-sm font-medium transition",
                isActive ? "bg-teal/10 text-teal" : "text-slate-600 hover:bg-slate-100 hover:text-ink"
              )}
              href={item.href}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
