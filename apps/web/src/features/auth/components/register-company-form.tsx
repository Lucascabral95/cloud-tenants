"use client";

import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useRegisterCompanyForm } from "../hooks/use-register-company-form";

export function RegisterCompanyForm() {
  const { form, isSubmitting, isSuccess, onSubmit } = useRegisterCompanyForm();
  const {
    register,
    formState: { errors }
  } = form;

  return (
    <Card>
      <CardContent>
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          {errors.root?.message ? <Alert tone="error">{errors.root.message}</Alert> : null}
          {isSuccess ? <Alert tone="success">Workspace onboarding started.</Alert> : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="company_name" label="Company" error={errors.company_name?.message}>
              <Input id="company_name" autoComplete="organization" {...register("company_name")} />
            </FormField>

            <FormField id="tenant_slug" label="Workspace slug" error={errors.tenant_slug?.message}>
              <Input id="tenant_slug" placeholder="acme" {...register("tenant_slug")} />
            </FormField>
          </div>

          <FormField id="owner_full_name" label="Owner name" error={errors.owner_full_name?.message}>
            <Input id="owner_full_name" autoComplete="name" {...register("owner_full_name")} />
          </FormField>

          <FormField id="owner_email" label="Owner email" error={errors.owner_email?.message}>
            <Input id="owner_email" type="email" autoComplete="email" {...register("owner_email")} />
          </FormField>

          <FormField id="owner_password" label="Password" error={errors.owner_password?.message}>
            <Input id="owner_password" type="password" autoComplete="new-password" {...register("owner_password")} />
          </FormField>

          <FormField id="initial_plan_code" label="Initial plan" error={errors.initial_plan_code?.message}>
            <Select id="initial_plan_code" {...register("initial_plan_code")}>
              <option value="FREE">FREE</option>
              <option value="PRO">PRO</option>
              <option value="ENTERPRISE">ENTERPRISE</option>
            </Select>
          </FormField>

          <Button type="submit" isLoading={isSubmitting}>
            Create workspace
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          Already registered?{" "}
          <Link className="font-medium text-teal hover:underline" href="/auth/login">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
