import { z } from "zod";

export const projectStatusSchema = z.enum(["ACTIVE", "PAUSED", "COMPLETED", "ARCHIVED"]);
export const projectPrioritySchema = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);
export const projectHealthSchema = z.enum(["ON_TRACK", "AT_RISK", "BLOCKED"]);
export const projectTaskStatusSchema = z.enum(["TODO", "DONE"]);

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, "Project name must have at least 2 characters.").max(120, "Project name is too long."),
  description: z.string().trim().max(2000, "Description is too long.").optional().or(z.literal("")),
  priority: projectPrioritySchema.default("MEDIUM"),
  due_date: z.string().optional().or(z.literal("")),
  owner_user_id: z.string().uuid("Owner must be a valid user id.").optional().or(z.literal("")),
  labels: z.array(z.string().trim().min(1).max(40)).max(8, "A project can have up to 8 labels.").optional()
});

export type CreateProjectFormValues = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2, "Project name must have at least 2 characters.").max(120, "Project name is too long.").optional(),
  description: z.string().trim().max(2000, "Description is too long.").optional().or(z.literal("")),
  status: projectStatusSchema.optional(),
  priority: projectPrioritySchema.optional(),
  health: projectHealthSchema.optional(),
  due_date: z.string().optional().or(z.literal("")),
  owner_user_id: z.string().uuid("Owner must be a valid user id.").optional().or(z.literal("")),
  labels: z.array(z.string().trim().min(1).max(40)).max(8).optional()
});

export type UpdateProjectFormValues = z.infer<typeof updateProjectSchema>;

export const createProjectTaskSchema = z.object({
  title: z.string().trim().min(2, "Task title must have at least 2 characters.").max(160, "Task title is too long."),
  assignee_user_id: z.string().uuid("Assignee must be a valid user id.").optional().or(z.literal("")),
  due_date: z.string().optional().or(z.literal(""))
});

export type CreateProjectTaskFormValues = z.infer<typeof createProjectTaskSchema>;

export const updateProjectTaskSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  status: projectTaskStatusSchema.optional(),
  assignee_user_id: z.string().uuid("Assignee must be a valid user id.").optional().or(z.literal("")),
  due_date: z.string().optional().or(z.literal("")),
  position: z.number().int().min(0).optional()
});

export const createProjectNoteSchema = z.object({
  body: z.string().trim().min(2, "Note must have at least 2 characters.").max(4000, "Note is too long.")
});

export type CreateProjectNoteFormValues = z.infer<typeof createProjectNoteSchema>;

export const addProjectMemberSchema = z.object({
  user_id: z.string().uuid("Member must be a valid user id."),
  role: z.enum(["OWNER", "CONTRIBUTOR", "VIEWER"]).default("CONTRIBUTOR")
});
