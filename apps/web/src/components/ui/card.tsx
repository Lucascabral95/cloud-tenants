import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/shared/utils/cn";

type CardProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
};

export function Card({ className, children, ...props }: CardProps) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-md border border-[#d8d6cf] bg-white shadow-[0_1px_0_rgba(16,40,63,0.05)]",
        className
      )}
      {...props}
    >
      {children}
    </section>
  );
}

export function CardHeader({ className, children, ...props }: CardProps) {
  return (
    <div className={cn("border-b border-[#d8d6cf] px-5 py-4 sm:px-6", className)} {...props}>
      {children}
    </div>
  );
}

export function CardContent({ className, children, ...props }: CardProps) {
  return (
    <div className={cn("p-5 sm:p-6", className)} {...props}>
      {children}
    </div>
  );
}
