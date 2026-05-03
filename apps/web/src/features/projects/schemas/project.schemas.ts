import { z } from "zod";

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, "Project name must have at least 2 characters.").max(120, "Project name is too long.")
});

export type CreateProjectFormValues = z.infer<typeof createProjectSchema>;
