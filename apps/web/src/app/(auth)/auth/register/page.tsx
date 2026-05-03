import { AuthShell } from "@/components/layout/auth-shell";
import { RegisterCompanyForm } from "@/features/auth/components/register-company-form";

export default function RegisterPage() {
  return (
    <AuthShell title="Create company workspace" subtitle="Start tenant onboarding and create the owner account.">
      <RegisterCompanyForm />
    </AuthShell>
  );
}
