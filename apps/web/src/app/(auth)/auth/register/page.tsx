import { AuthShell } from "@/components/layout/auth-shell";
import { RegisterCompanyForm } from "@/features/auth/components/register-company-form";

export default function RegisterPage() {
  return (
    <AuthShell title="Crea tu workspace" subtitle="Configura tu empresa, tu owner y el primer plan del tenant.">
      <RegisterCompanyForm />
    </AuthShell>
  );
}
