import type { ReactNode } from "react";
import { cn } from "@/shared/utils/cn";

type AlertTone = "info" | "success" | "error";

type AlertProps = {
  tone?: AlertTone;
  children: ReactNode;
};

const tones: Record<AlertTone, string> = {
  info: "border-slate-200 bg-slate-50 text-slate-700",
  success: "border-teal/20 bg-teal/10 text-teal",
  error: "border-rose-200 bg-rose-50 text-rose-700"
};

export function Alert({ tone = "info", children }: AlertProps) {
  return <div className={cn("rounded-md border px-3 py-2 text-sm", tones[tone])}>{children}</div>;
}
