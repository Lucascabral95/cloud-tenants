import type { ReactNode } from "react";
import { AuthPageShell } from "@/features/auth/components/auth-page-shell";

type AuthShellProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
};

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <AuthPageShell title={title} subtitle={subtitle}>
      {children}
    </AuthPageShell>
  );
}
