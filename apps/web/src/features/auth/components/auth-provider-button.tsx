import type { ReactNode } from "react";
import { cn } from "@/shared/utils/cn";

type AuthProviderButtonProps = {
  label: string;
  icon: ReactNode;
  className?: string;
};

export function AuthProviderButton({ label, icon, className }: AuthProviderButtonProps) {
  return (
    <button
      aria-disabled="true"
      className={cn(
        "flex h-[74px] flex-col items-center justify-center gap-2 rounded-md border border-[#e1dfdd] bg-white px-3 text-sm font-medium text-[#111111] shadow-[0_1px_2px_rgba(15,15,15,0.04)] transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2383e2]/30 disabled:cursor-not-allowed disabled:opacity-100",
        className
      )}
      disabled
      title="Proveedor no configurado"
      type="button"
    >
      <span className="flex h-5 w-5 items-center justify-center text-base font-semibold leading-none">{icon}</span>
      <span>{label}</span>
    </button>
  );
}
