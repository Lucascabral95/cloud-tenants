import { AuthShell } from "@/components/layout/auth-shell";
import { LoginForm } from "@/features/auth/components/login-form";

export default function LoginPage() {
  return (
    <AuthShell title="Sign in" subtitle="Access your workspace, projects, billing and usage controls.">
      <LoginForm />
    </AuthShell>
  );
}
