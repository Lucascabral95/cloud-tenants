import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Post,
  Query,
  Req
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

const billingCheckoutSchema = billingUpgradeSchema.extend({
  customer_email: z.string().email().nullable().optional()
});

const billingPortalSchema = z.object({
  tenant_id: z.string().uuid(),
  idempotency_key: z.string().min(8)
});

const trialSubscriptionSchema = z.object({
  tenant_id: z.string().uuid(),
  plan_code: z.enum(["FREE", "PRO", "ENTERPRISE"]),
  idempotency_key: z.string().min(8)
});

const cancelSubscriptionSchema = z.object({
  tenant_id: z.string().uuid()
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

  @Post("trial-subscription")
  async createTrialSubscription(@Body() body: unknown) {
    const parsed = trialSubscriptionSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid trial subscription request",
        correlation_id: "billing-service"
      });
    }

    try {
      return await this.billingService.createTrialSubscription({
        tenantId: parsed.data.tenant_id,
        planCode: parsed.data.plan_code,
        idempotencyKey: parsed.data.idempotency_key
      });
    } catch (error) {
      throw translateBillingHttpError(error);
    }
  }

  @Post("subscription/cancel")
  async cancelSubscription(@Body() body: unknown) {
    const parsed = cancelSubscriptionSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid subscription cancellation request",
        correlation_id: "billing-service"
      });
    }

    try {
      return await this.billingService.cancelCurrentSubscription(parsed.data.tenant_id);
    } catch (error) {
      throw translateBillingHttpError(error);
    }
  }

  @Post("checkout")
  async createCheckoutSession(@Body() body: unknown) {
    const parsed = billingCheckoutSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid billing checkout request",
        correlation_id: "billing-service"
      });
    }

    try {
      return await this.billingService.createCheckoutSession({
        tenantId: parsed.data.tenant_id,
        targetPlanCode: parsed.data.target_plan_code,
        changedBy: parsed.data.changed_by,
        customerEmail: parsed.data.customer_email ?? null,
        idempotencyKey: parsed.data.idempotency_key
      });
    } catch (error) {
      throw translateBillingHttpError(error);
    }
  }

  @Post("portal")
  async createPortalSession(@Body() body: unknown) {
    const parsed = billingPortalSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid billing portal request",
        correlation_id: "billing-service"
      });
    }

    try {
      return await this.billingService.createPortalSession({
        tenantId: parsed.data.tenant_id,
        idempotencyKey: parsed.data.idempotency_key
      });
    } catch (error) {
      throw translateBillingHttpError(error);
    }
  }

  @Post("stripe/webhook")
  async handleStripeWebhook(@Req() request: { rawBody?: Buffer; headers: Record<string, string | string[] | undefined> }) {
    const signature = headerValue(request.headers["stripe-signature"]);
    const rawBody = request.rawBody;

    if (!rawBody || !signature) {
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "Stripe webhook raw body and signature are required",
        correlation_id: "billing-service"
      });
    }

    try {
      return await this.billingService.handleStripeWebhook({
        rawBody,
        signature
      });
    } catch (error) {
      if (isStripeWebhookValidationError(error)) {
        throw new BadRequestException({
          code: "STRIPE_WEBHOOK_INVALID",
          message: error instanceof Error ? error.message : "Stripe webhook is invalid",
          correlation_id: "billing-service"
        });
      }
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

function headerValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function isStripeWebhookValidationError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  return /signature|timestamp|payload/i.test(error.message);
}
