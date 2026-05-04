"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useCreateProject } from "../hooks/use-create-project";

type CreateProjectFormProps = {
  compact?: boolean;
};

export function CreateProjectForm({ compact = false }: CreateProjectFormProps) {
  const { form, isSubmitting, onSubmit } = useCreateProject();
  const {
    register,
    setValue,
    watch,
    formState: { errors }
  } = form;
  const labels = watch("labels") ?? [];

  return (
    <form className="flex flex-col gap-4" onSubmit={onSubmit}>
      {errors.root?.message ? <Alert tone="error">{errors.root.message}</Alert> : null}
      <FormField id="project-name" label="Project name" error={errors.name?.message}>
        <Input id="project-name" placeholder="Customer portal" {...register("name")} />
      </FormField>
      {!compact ? (
        <FormField id="project-description" label="Description" error={errors.description?.message}>
          <Input id="project-description" placeholder="Short operational context" {...register("description")} />
        </FormField>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="project-priority" label="Priority" error={errors.priority?.message}>
          <Select id="project-priority" {...register("priority")}>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
          </Select>
        </FormField>
        <FormField id="project-due-date" label="Due date" error={errors.due_date?.message}>
          <Input id="project-due-date" type="date" {...register("due_date")} />
        </FormField>
      </div>
      {!compact ? (
        <FormField id="project-labels" label="Labels" error={errors.labels?.message}>
          <Input
            id="project-labels"
            placeholder="API, onboarding, risk"
            value={labels.join(", ")}
            onChange={(event) =>
              setValue(
                "labels",
                event.target.value
                  .split(",")
                  .map((label) => label.trim())
                  .filter(Boolean),
                { shouldValidate: true }
              )
            }
          />
        </FormField>
      ) : null}
      <Button type="submit" isLoading={isSubmitting}>
        Create project
      </Button>
    </form>
  );
}
