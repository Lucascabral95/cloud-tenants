import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/shared/utils/cn";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "notion";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  isLoading?: boolean;
  children: ReactNode;
};

const variants: Record<ButtonVariant, string> = {
  primary: "bg-[#21384f] text-white hover:bg-[#10283f] focus-visible:ring-[#21384f]",
  secondary: "border border-[#d8d6cf] bg-white text-[#10283f] hover:border-[#21384f] hover:bg-[#f7f7f4] focus-visible:ring-[#21384f]",
  ghost: "text-slate-600 hover:bg-slate-100 focus-visible:ring-slate-300",
  danger: "bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-500",
  notion: "bg-[#2383e2] text-white shadow-[0_1px_2px_rgba(15,15,15,0.08)] hover:bg-[#1f76cc] focus-visible:ring-[#2383e2]"
};

export function Button({ className, variant = "primary", isLoading = false, disabled, children, ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex h-10 items-center justify-center rounded-md px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
        variants[variant],
        className
      )}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? "Working..." : children}
    </button>
  );
}
