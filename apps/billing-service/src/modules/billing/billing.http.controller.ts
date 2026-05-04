import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Post,
  Query
} from "@nestjs/common";
import { z } from "zod";
import {
  BillingService,
  IdempotencyConflictError,
  PlanNotFoundError,
  SubscriptionNotFoundError
} from "./billing.service";

const billingSummaryQuerySchema = z.object({
  tenant_id: z.string().uuid()
});

const billingInvoicesQuerySchema = z.object({
  tenant_id: z.string().uuid(),
  page_size: z.coerce.number().int().positive().max(20).optional()
});

const billingUpgradeSchema = z.object({
  tenant_id: z.string().uuid(),
  target_plan_code: z.enum(["PRO", "ENTERPRISE"]),
  changed_by: z.string().uuid(),
  idempotency_key: z.string().min(8)
});

@Controller("internal/billing")
export class BillingHttpController {
  constructor(private readonly billingService: BillingService) {}

  @Get("summary")
  async getSummary(@Query() query: Record<string, string | undefined>) {
    const parsed = billingSummaryQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "tenant_id is required",
        correlation_id: "billing-service"
      });
    }

    try {
      return await this.billingService.getSummary(parsed.data.tenant_id);
    } catch (error) {
      throw translateBillingHttpError(error);
    }
  }

  @Get("plans")
  async listPlans() {
    return {
      items: await this.billingService.listPlans()
    };
  }

  @Get("invoices")
  async listInvoices(@Query() query: Record<string, string | undefined>) {
    const parsed = billingInvoicesQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "tenant_id is required",
        correlation_id: "billing-service"
      });
    }

    try {
      return {
        items: await this.billingService.listInvoices(parsed.data.tenant_id, parsed.data.page_size ?? 8)
      };
    } catch (error) {
      throw translateBillingHttpError(error);
    }
  }

  @Post("upgrade")
  async upgradePlan(@Body() body: unknown) {
    const parsed = billingUpgradeSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid billing upgrade request",
        correlation_id: "billing-service"
      });
    }

    try {
      return await this.billingService.updateSubscriptionPlan({
        tenantId: parsed.data.tenant_id,
        newPlanCode: parsed.data.target_plan_code,
        changedBy: parsed.data.changed_by,
        idempotencyKey: parsed.data.idempotency_key
      });
    } catch (error) {
      throw translateBillingHttpError(error);
    }
  }
}

function translateBillingHttpError(error: unknown): HttpException {
  if (error instanceof IdempotencyConflictError) {
    return new HttpException(
      {
        code: "IDEMPOTENCY_CONFLICT",
        message: error.message,
        correlation_id: "billing-service"
      },
      HttpStatus.CONFLICT
    );
  }

  if (error instanceof PlanNotFoundError) {
    return new HttpException(
      {
        code: "PLAN_NOT_FOUND",
        message: error.message,
        correlation_id: "billing-service"
      },
      HttpStatus.NOT_FOUND
    );
  }

  if (error instanceof SubscriptionNotFoundError) {
    return new HttpException(
      {
        code: "SUBSCRIPTION_NOT_FOUND",
        message: error.message,
        correlation_id: "billing-service"
      },
      HttpStatus.NOT_FOUND
    );
  }

  return new HttpException(
    {
      code: "BILLING_SERVICE_ERROR",
      message: error instanceof Error ? error.message : "Billing service failed.",
      correlation_id: "billing-service"
    },
    HttpStatus.INTERNAL_SERVER_ERROR
  );
}
