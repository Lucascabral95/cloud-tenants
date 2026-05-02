import { Controller } from "@nestjs/common";
import { GrpcMethod } from "@nestjs/microservices";
import { BillingService } from "../modules/billing/billing.service";

@Controller()
export class BillingGrpcController {
  constructor(private readonly billingService: BillingService) {}

  @GrpcMethod("BillingService", "CreateTrialSubscription")
  createTrialSubscription(request: { tenantId: string; planCode: string; idempotencyKey: string }) {
    return this.billingService.createTrialSubscription(request);
  }

  @GrpcMethod("BillingService", "UpdateSubscriptionPlan")
  updateSubscriptionPlan(request: {
    tenantId: string;
    newPlanCode: string;
    changedBy: string;
    idempotencyKey: string;
  }) {
    return this.billingService.updateSubscriptionPlan(request);
  }
}
