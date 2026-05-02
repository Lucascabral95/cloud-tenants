import { Injectable } from "@nestjs/common";
import { SagaStep, SagaStepStatus } from "../steps/saga-step";

export type StartTenantOnboardingCommand = {
  companyName: string;
  tenantSlug: string;
  ownerEmail: string;
  ownerPassword: string;
  ownerFullName: string;
  initialPlanCode: "FREE" | "PRO" | "ENTERPRISE";
  idempotencyKey: string;
};

@Injectable()
export class TenantOnboardingWorkflow {
  plan(command: StartTenantOnboardingCommand): SagaStep[] {
    if (!command.companyName || !command.tenantSlug || !command.ownerEmail || !command.idempotencyKey) {
      throw new Error("invalid tenant onboarding command");
    }

    return [
      step("CREATE_TENANT"),
      step("CREATE_OWNER_USER"),
      step("CREATE_SUBSCRIPTION"),
      step("INITIALIZE_USAGE_QUOTA"),
      step("ACTIVATE_TENANT"),
      step("PUBLISH_ONBOARDING_COMPLETED")
    ];
  }
}

function step(name: string): SagaStep {
  return {
    name,
    status: SagaStepStatus.Pending,
    attempts: 0
  };
}
