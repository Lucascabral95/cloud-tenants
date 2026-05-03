import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/shared/utils/cn";

type BadgeTone = "slate" | "teal" | "amber" | "rose";

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: BadgeTone;
  children: ReactNode;
};

const tones: Record<BadgeTone, string> = {
  slate: "bg-slate-100 text-slate-700",
  teal: "bg-teal/10 text-teal",
  amber: "bg-amber/10 text-amber",
  rose: "bg-rose-50 text-rose-700"
};

export function Badge({ className, tone = "slate", children, ...props }: BadgeProps) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium", tones[tone], className)} {...props}>
      {children}
    </span>
  );
}
