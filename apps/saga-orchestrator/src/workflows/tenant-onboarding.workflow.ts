import { Injectable } from "@nestjs/common";
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { SagaStatus } from "../common/saga-status";
import { UnitOfWork } from "../infrastructure/database/unit-of-work";
import { SagaStep, SagaStepStatus } from "../steps/saga-step";
import { IdempotencyConflictError } from "./infrastructure/postgres/saga.errors";
import { IdempotencyRepository } from "./infrastructure/postgres/idempotency.repository";
import { SagaEventsRepository } from "./infrastructure/postgres/saga-events.repository";
import { SagaInstancesRepository } from "./infrastructure/postgres/saga-instances.repository";
import { SagaStepsRepository } from "./infrastructure/postgres/saga-steps.repository";
import { OwnerCredentialsMismatchError, TenantSlugAlreadyExistsError } from "./tenant-onboarding.errors";

export type StartTenantOnboardingCommand = {
  companyName: string;
  tenantSlug: string;
  ownerEmail: string;
  ownerPassword: string;
  ownerFullName: string;
  initialPlanCode: "FREE" | "PRO" | "ENTERPRISE";
  idempotencyKey: string;
};

export type StartTenantOnboardingResult = {
  sagaId: string;
  status: SagaStatus;
  steps: SagaStep[];
};

@Injectable()
export class TenantOnboardingWorkflow {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly sagaInstancesRepository: SagaInstancesRepository,
    private readonly sagaStepsRepository: SagaStepsRepository,
    private readonly sagaEventsRepository: SagaEventsRepository,
    private readonly idempotencyRepository: IdempotencyRepository
  ) {}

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

  async start(command: StartTenantOnboardingCommand): Promise<StartTenantOnboardingResult> {
    const steps = this.plan(command);
    const requestHash = createRequestHash(command);
    const operation = "saga.start-tenant-onboarding";

    return this.unitOfWork.runInTransaction("saga.start-tenant-onboarding", async (client) => {
      const idempotencyRecord = await this.idempotencyRepository.reserve(
        operation,
        command.idempotencyKey,
        requestHash,
        expiresInHours(24),
        client
      );

      if (!idempotencyRecord) {
        throw new Error("failed to reserve idempotency key");
      }

      if (idempotencyRecord.requestHash !== requestHash) {
        throw new IdempotencyConflictError("idempotency key was reused with a different request");
      }

      if (idempotencyRecord.status === "COMPLETED") {
        return idempotencyRecord.responsePayload as StartTenantOnboardingResult;
      }

      const existingSlugOnboarding = await this.sagaInstancesRepository.findTenantOnboardingBySlugForUpdate(
        command.tenantSlug,
        command.idempotencyKey,
        client
      );
      if (existingSlugOnboarding) {
        throw new TenantSlugAlreadyExistsError(command.tenantSlug);
      }

      const existingOwnerOnboarding = await this.sagaInstancesRepository.findTenantOnboardingByOwnerEmailForUpdate(
        command.ownerEmail,
        command.idempotencyKey,
        client
      );
      if (existingOwnerOnboarding && !ownerPasswordMatches(existingOwnerOnboarding.context, command.ownerPassword)) {
        throw new OwnerCredentialsMismatchError(command.ownerEmail);
      }

      const sagaInstance = await this.sagaInstancesRepository.createRunningInstance(
        {
          sagaType: "TENANT_ONBOARDING",
          aggregateType: "TENANT",
          aggregateId: null,
          status: SagaStatus.Running,
          idempotencyKey: command.idempotencyKey,
          correlationId: command.idempotencyKey,
          context: {
            company_name: command.companyName,
            tenant_slug: command.tenantSlug,
            owner_email: command.ownerEmail,
            owner_full_name: command.ownerFullName,
            initial_plan_code: command.initialPlanCode,
            owner_password_ciphertext: encryptSecret(command.ownerPassword),
            idempotency_key: command.idempotencyKey
          }
        },
        client
      );

      const persistedSteps: SagaStep[] = [];
      for (const [index, currentStep] of steps.entries()) {
        await this.sagaStepsRepository.createStep(
          {
            sagaInstanceId: sagaInstance.id,
            name: currentStep.name,
            sequenceNo: index + 1,
            status: currentStep.status,
            attempts: currentStep.attempts,
            requestPayload: {
              step_name: currentStep.name
            }
          },
          client
        );

        persistedSteps.push(currentStep);
      }

      await this.sagaEventsRepository.appendEvent(
        {
          sagaInstanceId: sagaInstance.id,
          eventType: "SAGA_STARTED",
          payload: {
            saga_type: "TENANT_ONBOARDING",
            tenant_slug: command.tenantSlug,
            step_count: persistedSteps.length
          }
        },
        client
      );

      const response = {
        sagaId: sagaInstance.id,
        status: SagaStatus.Running,
        steps: persistedSteps
      };

      await this.idempotencyRepository.markCompleted(operation, command.idempotencyKey, response, client);
      return response;
    });
  }
}

function step(name: string): SagaStep {
  return {
    name,
    status: SagaStepStatus.Pending,
    attempts: 0
  };
}

function createRequestHash(command: StartTenantOnboardingCommand): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        companyName: command.companyName,
        tenantSlug: command.tenantSlug,
        ownerEmail: command.ownerEmail,
        ownerFullName: command.ownerFullName,
        initialPlanCode: command.initialPlanCode,
        ownerPassword: command.ownerPassword
      })
    )
    .digest("hex");
}

function expiresInHours(hours: number): Date {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

function encryptSecret(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, ciphertext].map((part) => part.toString("base64url")).join(".");
}

function ownerPasswordMatches(context: Record<string, unknown>, candidatePassword: string): boolean {
  const encryptedPassword = stringContextValue(context, "owner_password_ciphertext");
  if (!encryptedPassword) {
    return false;
  }

  try {
    return constantTimeEquals(decryptSecret(encryptedPassword), candidatePassword);
  } catch {
    return false;
  }
}

function decryptSecret(value: string): string {
  const [ivRaw, tagRaw, ciphertextRaw] = value.split(".");
  if (!ivRaw || !tagRaw || !ciphertextRaw) {
    throw new Error("invalid encrypted saga payload");
  }

  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivRaw, "base64url"));
  decipher.setAuthTag(Buffer.from(tagRaw, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextRaw, "base64url")),
    decipher.final()
  ]).toString("utf8");
}

function constantTimeEquals(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, "utf8");
  const rightBuffer = Buffer.from(right, "utf8");
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function stringContextValue(context: Record<string, unknown>, key: string): string | null {
  const value = context[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function encryptionKey(): Buffer {
  return createHash("sha256")
    .update(process.env.SAGA_PAYLOAD_ENCRYPTION_KEY ?? "cloudtenants-local-saga-payload-key")
    .digest();
}
