"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { AuthDivider } from "./auth-divider";
import { AuthProviderGrid } from "./auth-provider-grid";
import { AuthRouteLink } from "./auth-route-link";
import { PasswordRequirements } from "./password-requirements";
import { useRegisterCompanyForm } from "../hooks/use-register-company-form";

export function RegisterCompanyForm() {
  const { form, isSubmitting, isSuccess, onSubmit } = useRegisterCompanyForm();
  const {
    register,
    formState: { errors },
  } = form;
  const passwordValue = form.watch("owner_password") ?? "";
  const inputClassName =
    "h-11 border-[#d3d1cb] bg-white text-[#111111] placeholder:text-[#a8a6a1] focus:border-[#2383e2] focus:ring-[#2383e2]/15";

  return (
    <>
      <form className="flex flex-col gap-3" onSubmit={onSubmit}>
        {errors.root?.message ? (
          <Alert tone="error">{errors.root.message}</Alert>
        ) : null}
        {isSuccess ? (
          <Alert tone="success">Onboarding del workspace iniciado.</Alert>
        ) : null}

        <FormField
          id="company_name"
          label="Empresa"
          error={errors.company_name?.message}
        >
          <Input
            className={inputClassName}
            id="company_name"
            placeholder="Acme Inc."
            autoComplete="organization"
            {...register("company_name")}
          />
        </FormField>

        <FormField
          id="tenant_slug"
          label="Workspace"
          error={errors.tenant_slug?.message}
        >
          <Input
            className={inputClassName}
            id="tenant_slug"
            placeholder="acme"
            {...register("tenant_slug")}
          />
        </FormField>

        <FormField
          id="owner_full_name"
          label="Nombre del owner"
          error={errors.owner_full_name?.message}
        >
          <Input
            className={inputClassName}
            id="owner_full_name"
            placeholder="Lucas Garcia"
            autoComplete="name"
            {...register("owner_full_name")}
          />
        </FormField>

        <FormField
          id="owner_email"
          label="Correo electronico"
          error={errors.owner_email?.message}
        >
          <Input
            className={inputClassName}
            id="owner_email"
            placeholder="owner@acme.com"
            type="email"
            autoComplete="email"
            {...register("owner_email")}
          />
        </FormField>

        <FormField
          id="owner_password"
          label="Contrasena"
          error={errors.owner_password?.message}
        >
          <Input
            className={inputClassName}
            id="owner_password"
            placeholder="CloudTenants1!"
            type="password"
            autoComplete="new-password"
            {...register("owner_password")}
          />
          <PasswordRequirements value={passwordValue} />
        </FormField>

        <FormField
          id="initial_plan_code"
          label="Plan inicial"
          error={errors.initial_plan_code?.message}
        >
          <Select
            className={inputClassName}
            id="initial_plan_code"
            {...register("initial_plan_code")}
          >
            <option value="FREE">FREE</option>
            <option value="PRO">PRO</option>
            <option value="ENTERPRISE">ENTERPRISE</option>
          </Select>
        </FormField>

        <Button
          className="mt-2 h-10 w-full"
          type="submit"
          variant="notion"
          isLoading={isSubmitting}
        >
          Crear workspace
        </Button>
      </form>

      {/* <AuthDivider />
      <AuthProviderGrid /> */}
      <AuthRouteLink
        action="Inicia sesion"
        href="/auth/login"
        label="Ya tienes cuenta?"
      />
    </>
  );
}
