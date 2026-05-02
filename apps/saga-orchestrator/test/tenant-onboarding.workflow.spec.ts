import { TenantOnboardingWorkflow } from "../src/workflows/tenant-onboarding.workflow";

describe("TenantOnboardingWorkflow", () => {
  it("creates the expected onboarding step plan", () => {
    const workflow = new TenantOnboardingWorkflow();

    const steps = workflow.plan({
      companyName: "Acme",
      tenantSlug: "acme",
      ownerEmail: "owner@example.com",
      ownerPassword: "strong-password",
      ownerFullName: "Owner User",
      initialPlanCode: "FREE",
      idempotencyKey: "register-company-001"
    });

    expect(steps.map((item) => item.name)).toEqual([
      "CREATE_TENANT",
      "CREATE_OWNER_USER",
      "CREATE_SUBSCRIPTION",
      "INITIALIZE_USAGE_QUOTA",
      "ACTIVATE_TENANT",
      "PUBLISH_ONBOARDING_COMPLETED"
    ]);
  });
});
