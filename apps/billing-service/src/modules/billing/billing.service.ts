import { Injectable } from "@nestjs/common";

export type CreateTrialSubscriptionCommand = {
  tenantId: string;
  planCode: string;
  idempotencyKey: string;
};

export type UpdateSubscriptionPlanCommand = {
  tenantId: string;
  newPlanCode: string;
  changedBy: string;
  idempotencyKey: string;
};

@Injectable()
export class BillingService {
  createTrialSubscription(command: CreateTrialSubscriptionCommand) {
    if (!command.tenantId || !command.planCode || !command.idempotencyKey) {
      throw new Error("invalid trial subscription command");
    }

    return {
      subscriptionId: "pending-generated-subscription-id",
      status: "ACTIVE"
    };
  }

  updateSubscriptionPlan(command: UpdateSubscriptionPlanCommand) {
    if (!command.tenantId || !command.newPlanCode || !command.changedBy || !command.idempotencyKey) {
      throw new Error("invalid subscription plan command");
    }

    return {
      subscriptionId: "pending-generated-subscription-id",
      oldPlanCode: "FREE",
      newPlanCode: command.newPlanCode,
      status: "ACTIVE"
    };
  }
}
