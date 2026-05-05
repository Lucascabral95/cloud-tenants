import { loginSchema, passwordRequirements, registerCompanySchema } from "./auth.schemas";

describe("auth.schemas", () => {
  it("rejects passwords without punctuation in register", () => {
    const result = registerCompanySchema.safeParse({
      company_name: "CloudTenants",
      tenant_slug: "cloudtenants",
      owner_email: "owner@cloudtenants.test",
      owner_full_name: "Owner User",
      owner_password: "CloudTenants1",
      initial_plan_code: "FREE"
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toContain(
      "La contrasena debe incluir al menos un caracter de puntuacion."
    );
  });

  it("accepts a strong password and defaults the initial plan to FREE", () => {
    const result = registerCompanySchema.parse({
      company_name: "CloudTenants",
      tenant_slug: "cloudtenants",
      owner_email: "owner@cloudtenants.test",
      owner_full_name: "Owner User",
      owner_password: "CloudTenants1!"
    });

    expect(result.initial_plan_code).toBe("FREE");
  });

  it("requires a valid workspace slug in login", () => {
    const result = loginSchema.safeParse({
      email: "owner@cloudtenants.test",
      password: "CloudTenants1!",
      tenant_slug: "Cloud Tenants"
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toContain("Usa minusculas, numeros y guiones.");
  });

  it("keeps the password requirements list aligned with the strong password policy", () => {
    const samplePassword = "CloudTenants1!";

    expect(passwordRequirements).toHaveLength(5);
    expect(passwordRequirements.every((requirement) => requirement.test(samplePassword))).toBe(true);
  });
});
