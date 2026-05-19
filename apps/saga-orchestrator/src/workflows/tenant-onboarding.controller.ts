import { Body, Controller, Get, HttpCode, HttpException, HttpStatus, Param, Post } from "@nestjs/common";
import { z } from "zod";
import { TenantOnboardingWorkflow } from "./tenant-onboarding.workflow";
import { TenantOnboardingRunner } from "./tenant-onboarding.runner";
import { IdempotencyConflictError } from "./infrastructure/postgres/saga.errors";
import { TenantOnboardingBusinessError } from "./tenant-onboarding.errors";

const startTenantOnboardingSchema = z.object({
  company_name: z.string().trim().min(2),
  tenant_slug: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
  owner_email: z.string().trim().email(),
  owner_password: z.string().min(8),
  owner_full_name: z.string().trim().min(2),
  initial_plan_code: z.enum(["FREE", "PRO", "ENTERPRISE"]).default("FREE"),
  idempotency_key: z.string().trim().min(8)
});

@Controller("internal/sagas")
export class TenantOnboardingController {
  constructor(
    private readonly workflow: TenantOnboardingWorkflow,
    private readonly runner: TenantOnboardingRunner
  ) {}

  @Post("tenant-onboarding")
  @HttpCode(HttpStatus.ACCEPTED)
  async startTenantOnboarding(@Body() body: unknown) {
    const parsed = startTenantOnboardingSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(
        {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid tenant onboarding request.",
          correlation_id: "saga-orchestrator"
        },
        HttpStatus.BAD_REQUEST
      );
    }

    try {
      const result = await this.workflow.start({
        companyName: parsed.data.company_name,
        tenantSlug: parsed.data.tenant_slug.toLowerCase(),
        ownerEmail: parsed.data.owner_email.toLowerCase(),
        ownerPassword: parsed.data.owner_password,
        ownerFullName: parsed.data.owner_full_name,
        initialPlanCode: parsed.data.initial_plan_code,
        idempotencyKey: parsed.data.idempotency_key
      });

      void this.runner.drainOnce();
      return {
        saga_id: result.sagaId,
        status: result.status
      };
    } catch (error) {
      if (error instanceof TenantOnboardingBusinessError) {
        throw new HttpException(
          {
            code: error.code,
            message: error.message,
            correlation_id: "saga-orchestrator"
          },
          HttpStatus.CONFLICT
        );
      }

      if (error instanceof IdempotencyConflictError) {
        throw new HttpException(
          {
            code: "IDEMPOTENCY_CONFLICT",
            message: error.message,
            correlation_id: "saga-orchestrator"
          },
          HttpStatus.CONFLICT
        );
      }
      throw error;
    }
  }

  @Get(":sagaId")
  async getSagaStatus(@Param("sagaId") sagaId: string) {
    const status = await this.runner.getStatus(sagaId);
    if (!status) {
      throw new HttpException(
        {
          code: "SAGA_NOT_FOUND",
          message: "Saga was not found.",
          correlation_id: "saga-orchestrator"
        },
        HttpStatus.NOT_FOUND
      );
    }
    return status;
  }
}
