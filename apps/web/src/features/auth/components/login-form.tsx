"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { AuthDivider } from "./auth-divider";
import { AuthProviderGrid } from "./auth-provider-grid";
import { AuthRouteLink } from "./auth-route-link";
import { useLoginForm } from "../hooks/use-login-form";

export function LoginForm() {
  const { form, isSubmitting, onSubmit } = useLoginForm();
  const {
    register,
    formState: { errors },
  } = form;
  const inputClassName =
    "h-11 border-[#d3d1cb] bg-white text-[#111111] placeholder:text-[#a8a6a1] focus:border-[#2383e2] focus:ring-[#2383e2]/15";

  return (
    <>
      <form className="flex flex-col gap-3" onSubmit={onSubmit}>
        {errors.root?.message ? (
          <Alert tone="error">{errors.root.message}</Alert>
        ) : null}

        <FormField
          id="email"
          label="Correo electronico"
          error={errors.email?.message}
        >
          <Input
            className={inputClassName}
            id="email"
            placeholder="Escribe tu correo electronico"
            type="email"
            autoComplete="email"
            {...register("email")}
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
            autoComplete="organization"
            {...register("tenant_slug")}
          />
        </FormField>

        <FormField
          id="password"
          label="Contrasena"
          error={errors.password?.message}
        >
          <Input
            className={inputClassName}
            id="password"
            placeholder="Escribe tu contrasena"
            type="password"
            autoComplete="current-password"
            {...register("password")}
          />
        </FormField>

        <Button
          className="mt-2 h-10 w-full"
          type="submit"
          variant="notion"
          isLoading={isSubmitting}
        >
          Continuar
        </Button>
        {isSubmitting ? (
          <div className="mt-1 flex items-center justify-center gap-2 text-xs text-[#787774]">
            <Spinner className="h-3.5 w-3.5 border-slate-300 border-t-[#2383e2]" />
            <span>Iniciando sesion...</span>
          </div>
        ) : null}
      </form>

      {/* <AuthDivider />
      <AuthProviderGrid /> */}
      <AuthRouteLink
        action="Crea un workspace"
        href="/auth/register"
        label="¿Nuevo en CloudTenants?"
      />
    </>
  );
}
