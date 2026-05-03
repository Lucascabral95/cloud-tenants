import { z } from "zod";

export const passwordRequirements = [
  {
    id: "min_length",
    label: "8 caracteres",
    message: "La contrasena debe tener al menos 8 caracteres.",
    test: (value: string) => value.length >= 8
  },
  {
    id: "lowercase",
    label: "una minuscula",
    message: "La contrasena debe incluir al menos una minuscula.",
    test: (value: string) => /[a-z]/.test(value)
  },
  {
    id: "uppercase",
    label: "una mayuscula",
    message: "La contrasena debe incluir al menos una mayuscula.",
    test: (value: string) => /[A-Z]/.test(value)
  },
  {
    id: "number",
    label: "un numero",
    message: "La contrasena debe incluir al menos un numero.",
    test: (value: string) => /\d/.test(value)
  },
  {
    id: "punctuation",
    label: "una puntuacion",
    message: "La contrasena debe incluir al menos un caracter de puntuacion.",
    test: (value: string) => /[^\w\s]/.test(value)
  }
] as const;

const strongPasswordSchema = z.string().superRefine((value, context) => {
  for (const requirement of passwordRequirements) {
    if (!requirement.test(value)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: requirement.message
      });
    }
  }
});

export const loginSchema = z.object({
  email: z.string().trim().email("Ingresa un correo valido."),
  password: z.string().min(1, "La contrasena es obligatoria."),
  tenant_slug: z
    .string()
    .trim()
    .min(2, "El workspace es obligatorio.")
    .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/, "Usa minusculas, numeros y guiones.")
});

export const registerCompanySchema = z.object({
  company_name: z.string().trim().min(2, "La empresa debe tener al menos 2 caracteres."),
  tenant_slug: z
    .string()
    .trim()
    .min(3, "El workspace debe tener al menos 3 caracteres.")
    .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/, "Usa minusculas, numeros y guiones."),
  owner_email: z.string().trim().email("Ingresa un correo valido."),
  owner_full_name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres."),
  owner_password: strongPasswordSchema,
  initial_plan_code: z.enum(["FREE", "PRO", "ENTERPRISE"]).default("FREE")
});

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterCompanyFormValues = z.infer<typeof registerCompanySchema>;
