import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email."),
  password: z.string().min(1, "Password is required."),
  tenant_slug: z
    .string()
    .trim()
    .min(2, "Workspace slug is required.")
    .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/, "Use lowercase letters, numbers and hyphens.")
});

export const registerCompanySchema = z.object({
  company_name: z.string().trim().min(2, "Company name must have at least 2 characters."),
  tenant_slug: z
    .string()
    .trim()
    .min(3, "Workspace slug must have at least 3 characters.")
    .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/, "Use lowercase letters, numbers and hyphens."),
  owner_email: z.string().trim().email("Enter a valid email."),
  owner_full_name: z.string().trim().min(2, "Owner name must have at least 2 characters."),
  owner_password: z.string().min(12, "Password must have at least 12 characters."),
  initial_plan_code: z.enum(["FREE", "PRO", "ENTERPRISE"]).default("FREE")
});

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterCompanyFormValues = z.infer<typeof registerCompanySchema>;
