"use client";

import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useLoginForm } from "../hooks/use-login-form";

export function LoginForm() {
  const { form, isSubmitting, onSubmit } = useLoginForm();
  const {
    register,
    formState: { errors }
  } = form;

  return (
    <Card>
      <CardContent>
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          {errors.root?.message ? <Alert tone="error">{errors.root.message}</Alert> : null}

          <FormField id="email" label="Email" error={errors.email?.message}>
            <Input id="email" type="email" autoComplete="email" {...register("email")} />
          </FormField>

          <FormField id="tenant_slug" label="Workspace slug" error={errors.tenant_slug?.message}>
            <Input id="tenant_slug" autoComplete="organization" {...register("tenant_slug")} />
          </FormField>

          <FormField id="password" label="Password" error={errors.password?.message}>
            <Input id="password" type="password" autoComplete="current-password" {...register("password")} />
          </FormField>

          <Button type="submit" isLoading={isSubmitting}>
            Sign in
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          New workspace?{" "}
          <Link className="font-medium text-teal hover:underline" href="/auth/register">
            Create company account
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
