"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useCreateProject } from "../hooks/use-create-project";

export function CreateProjectForm() {
  const { form, isSubmitting, onSubmit } = useCreateProject();
  const {
    register,
    formState: { errors }
  } = form;

  return (
    <form className="flex flex-col gap-4" onSubmit={onSubmit}>
      {errors.root?.message ? <Alert tone="error">{errors.root.message}</Alert> : null}
      <FormField id="project-name" label="Project name" error={errors.name?.message}>
        <Input id="project-name" placeholder="Customer portal" {...register("name")} />
      </FormField>
      <Button type="submit" isLoading={isSubmitting}>
        Create project
      </Button>
    </form>
  );
}
