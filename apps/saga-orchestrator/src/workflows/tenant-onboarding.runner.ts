import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { createDecipheriv, createHash, randomUUID } from "node:crypto";
import { SagaStatus } from "../common/saga-status";
import { DatabaseService } from "../infrastructure/database/database.service";
import { UnitOfWork } from "../infrastructure/database/unit-of-work";
import { DatabaseExecutor } from "../infrastructure/database/database.types";

type SagaRow = {
  id: string;
  status: SagaStatus;
  context: Record<string, unknown>;
};

type SagaStepRow = {
  id: string;
  name: string;
  sequence_no: number;
  status: string;
  attempts: number;
  response_payload: Record<string, unknown> | null;
  error_message: string | null;
};

type SagaStatusRow = {
  id: string;
  saga_type: string;
  status: string;
};

const completedStepStatus = "COMPLETED";
const failedTerminalStatuses = new Set([
  SagaStatus.Failed,
  SagaStatus.Compensated,
  SagaStatus.CompensationFailed
]);

@Injectable()
export class TenantOnboardingRunner implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TenantOnboardingRunner.name);
  private timer: NodeJS.Timeout | null = null;
  private draining = false;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly unitOfWork: UnitOfWork
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.drainOnce();
    }, pollIntervalMs());
    void this.drainOnce();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  async getStatus(sagaId: string) {
    const saga = await this.databaseService.query<SagaStatusRow>(
      "saga.status.find",
      `
        SELECT id::text, saga_type, status
        FROM saga_instances
        WHERE id = $1::uuid
      `,
      [sagaId]
    );
    if (saga.rowCount === 0) {
      return null;
    }

    const steps = await this.databaseService.query<SagaStepRow>(
      "saga.status.steps",
      `
        SELECT id::text, name, sequence_no, status, attempts, response_payload, error_message
        FROM saga_steps
        WHERE saga_instance_id = $1::uuid
        ORDER BY sequence_no ASC
      `,
      [sagaId]
    );

    return {
      saga_id: saga.rows[0].id,
      saga_type: saga.rows[0].saga_type,
      status: saga.rows[0].status,
      steps: steps.rows.map((step) => ({
        name: step.name,
        status: step.status,
        attempts: step.attempts,
        error_message: step.error_message ?? ""
      }))
    };
  }

  async drainOnce(): Promise<void> {
    if (this.draining) {
      return;
    }
    this.draining = true;
    try {
      const saga = await this.claimRunnableSaga();
      if (!saga || failedTerminalStatuses.has(saga.status)) {
        return;
      }

      await this.runSaga(saga);
    } catch (error) {
      this.logger.error(
        JSON.stringify({
          service: "saga-orchestrator",
          component: "tenant-onboarding-runner",
          error: error instanceof Error ? error.message : "unknown error"
        })
      );
    } finally {
      this.draining = false;
    }
  }

  private async claimRunnableSaga(): Promise<SagaRow | null> {
    return this.unitOfWork.runInTransaction("saga.runner.claim", async (client) => {
      const result = await this.databaseService.query<SagaRow>(
        "saga.runner.find-runnable",
        `
          SELECT si.id::text, si.status, si.context
          FROM saga_instances si
          WHERE si.saga_type = 'TENANT_ONBOARDING'
            AND si.status IN ('RUNNING', 'COMPENSATING')
            AND (
              NOT EXISTS (
                SELECT 1
                FROM saga_steps completed_check
                WHERE completed_check.saga_instance_id = si.id
                  AND completed_check.status <> 'COMPLETED'
              )
              OR EXISTS (
              SELECT 1
              FROM saga_steps ss
              WHERE ss.saga_instance_id = si.id
                AND ss.status IN ('PENDING', 'FAILED')
                AND ss.next_attempt_at <= now()
              )
            )
          ORDER BY si.created_at ASC
          FOR UPDATE SKIP LOCKED
          LIMIT 1
        `,
        [],
        client
      );

      return result.rows[0] ?? null;
    });
  }

  private async runSaga(saga: SagaRow): Promise<void> {
    const steps = await this.readSteps(saga.id);
    const exhaustedStep = steps.find((step) => step.status === "FAILED" && step.attempts >= maxStepAttempts());
    if (exhaustedStep) {
      await this.compensate(saga, steps, exhaustedStep.error_message ?? `step ${exhaustedStep.name} failed`);
      return;
    }

    const nextStep = steps.find(
      (step) => (step.status === "PENDING" || step.status === "FAILED") && step.attempts < maxStepAttempts()
    );
    if (!nextStep) {
      if (steps.every((step) => step.status === completedStepStatus)) {
        await this.markSagaCompleted(saga.id, steps);
      }
      return;
    }

    await this.runStep(saga, nextStep);
  }

  private async readSteps(sagaId: string, executor?: DatabaseExecutor): Promise<SagaStepRow[]> {
    const result = await this.databaseService.query<SagaStepRow>(
      "saga.runner.read-steps",
      `
        SELECT id::text, name, sequence_no, status, attempts, response_payload, error_message
        FROM saga_steps
        WHERE saga_instance_id = $1::uuid
        ORDER BY sequence_no ASC
      `,
      [sagaId],
      executor
    );
    return result.rows;
  }

  private async runStep(saga: SagaRow, step: SagaStepRow): Promise<void> {
    const runningStep = await this.markStepRunning(step.id);
    try {
      const response = await this.executeStep(saga, step.name);
      await this.unitOfWork.runInTransaction("saga.runner.step-completed", async (client) => {
        await this.databaseService.query(
          "saga.runner.mark-step-completed",
          `
            UPDATE saga_steps
            SET status = 'COMPLETED',
                response_payload = $2::jsonb,
                error_message = NULL,
                completed_at = now(),
                updated_at = now()
            WHERE id = $1::uuid
          `,
          [runningStep.id, response],
          client
        );
        await this.databaseService.query(
          "saga.runner.insert-step-attempt-success",
          `
            INSERT INTO saga_step_attempts (saga_step_id, attempt_number, request_payload, response_payload, error_message)
            VALUES ($1::uuid, $2, $3::jsonb, $4::jsonb, NULL)
          `,
          [runningStep.id, runningStep.attempts, { step_name: step.name }, response],
          client
        );
        await this.appendSagaEvent(saga.id, `${step.name}_COMPLETED`, response, client);
        if (step.name === "CREATE_TENANT") {
          await this.databaseService.query(
            "saga.runner.set-aggregate-id",
            "UPDATE saga_instances SET aggregate_id = $2::uuid, updated_at = now() WHERE id = $1::uuid",
            [saga.id, stringField(response, "tenant_id")],
            client
          );
        }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown step error";
      await this.markStepFailed(saga.id, runningStep.id, runningStep.attempts, step.name, message);
    }
  }

  private async markStepRunning(stepId: string): Promise<SagaStepRow> {
    return this.unitOfWork.runInTransaction("saga.runner.step-running", async (client) => {
      const result = await this.databaseService.query<SagaStepRow>(
        "saga.runner.mark-step-running",
        `
          UPDATE saga_steps
          SET status = 'RUNNING',
              attempts = attempts + 1,
              started_at = COALESCE(started_at, now()),
              updated_at = now()
          WHERE id = $1::uuid
          RETURNING id::text, name, sequence_no, status, attempts, response_payload, error_message
        `,
        [stepId],
        client
      );
      return result.rows[0];
    });
  }

  private async markStepFailed(
    sagaId: string,
    stepId: string,
    attemptNumber: number,
    stepName: string,
    message: string
  ): Promise<void> {
    await this.unitOfWork.runInTransaction("saga.runner.step-failed", async (client) => {
      await this.databaseService.query(
        "saga.runner.mark-step-failed",
        `
          UPDATE saga_steps
          SET status = 'FAILED',
              error_message = $2,
              next_attempt_at = now() + ($3::text || ' milliseconds')::interval,
              completed_at = now(),
              updated_at = now()
          WHERE id = $1::uuid
        `,
        [stepId, message, retryDelayMs()],
        client
      );
      await this.databaseService.query(
        "saga.runner.insert-step-attempt-failure",
        `
          INSERT INTO saga_step_attempts (saga_step_id, attempt_number, request_payload, response_payload, error_message)
          VALUES ($1::uuid, $2, $3::jsonb, NULL, $4)
        `,
        [stepId, attemptNumber, { step_name: stepName }, message],
        client
      );
      await this.appendSagaEvent(sagaId, `${stepName}_FAILED`, { error_message: message }, client);
    });
  }

  private async executeStep(saga: SagaRow, stepName: string): Promise<Record<string, unknown>> {
    const context = saga.context;
    const rootKey = stringField(context, "idempotency_key") || stringField(context, "correlation_id");

    switch (stepName) {
      case "CREATE_TENANT":
        return this.postJSON(requiredEnv("TENANT_HTTP_URL"), "/internal/tenants", {
          name: stringField(context, "company_name"),
          slug: stringField(context, "tenant_slug"),
          idempotency_key: `${rootKey}:create-tenant`
        });
      case "CREATE_OWNER_USER": {
        const tenantId = await this.resolveTenantId(saga.id);
        return this.postJSON(requiredEnv("AUTH_HTTP_URL"), "/internal/auth/onboarding-owner", {
          tenant_id: tenantId,
          tenant_slug: stringField(context, "tenant_slug"),
          company_name: stringField(context, "company_name"),
          owner_email: stringField(context, "owner_email"),
          owner_password: decryptSecret(stringField(context, "owner_password_ciphertext")),
          owner_full_name: stringField(context, "owner_full_name"),
          idempotency_key: `${rootKey}:create-owner`
        });
      }
      case "CREATE_SUBSCRIPTION": {
        const tenantId = await this.resolveTenantId(saga.id);
        return this.postJSON(requiredEnv("BILLING_HTTP_URL"), "/internal/billing/trial-subscription", {
          tenant_id: tenantId,
          plan_code: stringField(context, "initial_plan_code"),
          idempotency_key: `${rootKey}:create-subscription`
        });
      }
      case "INITIALIZE_USAGE_QUOTA": {
        const tenantId = await this.resolveTenantId(saga.id);
        return this.postJSON(requiredEnv("USAGE_HTTP_URL"), "/internal/usage/plan-limits/sync", {
          tenant_id: tenantId,
          plan_code: stringField(context, "initial_plan_code"),
          idempotency_key: `${rootKey}:initialize-usage`
        });
      }
      case "ACTIVATE_TENANT": {
        const tenantId = await this.resolveTenantId(saga.id);
        await this.postJSON(requiredEnv("TENANT_HTTP_URL"), `/internal/tenants/${tenantId}/activate`, {
          idempotency_key: `${rootKey}:activate-tenant`
        });
        await this.postJSON(requiredEnv("AUTH_HTTP_URL"), "/internal/auth/onboarding-owner/activate", {
          tenant_id: tenantId
        });
        return { tenant_id: tenantId, status: "ACTIVE" };
      }
      case "PUBLISH_ONBOARDING_COMPLETED": {
        const tenantId = await this.resolveTenantId(saga.id);
        await this.enqueueOutboxEvent(saga.id, tenantId, "TenantOnboardingCompleted", {
          tenant_id: tenantId,
          tenant_slug: stringField(context, "tenant_slug"),
          owner_email: stringField(context, "owner_email")
        });
        await this.appendAuditLog(tenantId, saga, context);
        return { status: "PENDING_PUBLICATION" };
      }
      default:
        throw new Error(`unknown saga step '${stepName}'`);
    }
  }

  private async compensate(saga: SagaRow, steps: SagaStepRow[], reason: string): Promise<void> {
    await this.databaseService.query(
      "saga.runner.mark-compensating",
      "UPDATE saga_instances SET status = 'COMPENSATING', error_message = $2, updated_at = now() WHERE id = $1::uuid",
      [saga.id, reason]
    );

    const tenantId = await this.resolveTenantId(saga.id).catch(() => "");
    const completedSteps = [...steps].filter((step) => step.status === completedStepStatus).reverse();
    try {
      for (const step of completedSteps) {
        await this.runCompensation(saga, step, tenantId, reason);
      }
      await this.databaseService.query(
        "saga.runner.mark-compensated",
        `
          UPDATE saga_instances
          SET status = 'COMPENSATED',
              completed_at = now(),
              updated_at = now()
          WHERE id = $1::uuid
        `,
        [saga.id]
      );
    } catch (error) {
      await this.databaseService.query(
        "saga.runner.mark-compensation-failed",
        `
          UPDATE saga_instances
          SET status = 'COMPENSATION_FAILED',
              error_message = $2,
              updated_at = now()
          WHERE id = $1::uuid
        `,
        [saga.id, error instanceof Error ? error.message : "unknown compensation error"]
      );
    }
  }

  private async runCompensation(
    saga: SagaRow,
    step: SagaStepRow,
    tenantId: string,
    reason: string
  ): Promise<void> {
    await this.databaseService.query(
      "saga.runner.insert-compensation",
      `
        INSERT INTO saga_compensations (saga_instance_id, step_name, status, attempts, payload, started_at)
        VALUES ($1::uuid, $2, 'RUNNING', 1, $3::jsonb, now())
      `,
      [saga.id, step.name, { reason }]
    );

    switch (step.name) {
      case "INITIALIZE_USAGE_QUOTA":
        await this.postJSON(requiredEnv("USAGE_HTTP_URL"), "/internal/usage/plan-limits/disable", { tenant_id: tenantId });
        break;
      case "CREATE_SUBSCRIPTION":
        await this.postJSON(requiredEnv("BILLING_HTTP_URL"), "/internal/billing/subscription/cancel", { tenant_id: tenantId });
        break;
      case "CREATE_OWNER_USER":
        await this.postJSON(requiredEnv("AUTH_HTTP_URL"), "/internal/auth/onboarding-owner/compensate", { tenant_id: tenantId });
        break;
      case "CREATE_TENANT":
        await this.postJSON(requiredEnv("TENANT_HTTP_URL"), `/internal/tenants/${tenantId}/onboarding-failed`, { reason });
        break;
      default:
        break;
    }

    await this.databaseService.query(
      "saga.runner.mark-step-compensated",
      "UPDATE saga_steps SET status = 'COMPENSATED', updated_at = now() WHERE id = $1::uuid",
      [step.id]
    );
    await this.databaseService.query(
      "saga.runner.mark-compensation-completed",
      `
        UPDATE saga_compensations
        SET status = 'COMPLETED',
            completed_at = now()
        WHERE saga_instance_id = $1::uuid
          AND step_name = $2
          AND status = 'RUNNING'
      `,
      [saga.id, step.name]
    );
  }

  private async markSagaCompleted(sagaId: string, steps: SagaStepRow[]): Promise<void> {
    const resultPayload = {
      steps: steps.map((step) => ({ name: step.name, status: step.status }))
    };
    await this.databaseService.query(
      "saga.runner.mark-completed",
      `
        UPDATE saga_instances
        SET status = 'COMPLETED',
            result_payload = $2::jsonb,
            completed_at = now(),
            updated_at = now()
        WHERE id = $1::uuid
      `,
      [sagaId, resultPayload]
    );
  }

  private async resolveTenantId(sagaId: string): Promise<string> {
    const result = await this.databaseService.query<{ tenant_id: string }>(
      "saga.runner.resolve-tenant-id",
      `
        SELECT COALESCE(
          si.aggregate_id::text,
          (
            SELECT ss.response_payload->>'tenant_id'
            FROM saga_steps ss
            WHERE ss.saga_instance_id = si.id
              AND ss.name = 'CREATE_TENANT'
          )
        ) AS tenant_id
        FROM saga_instances si
        WHERE si.id = $1::uuid
      `,
      [sagaId]
    );
    const tenantId = result.rows[0]?.tenant_id;
    if (!tenantId) {
      throw new Error("tenant id is not available yet");
    }
    return tenantId;
  }

  private async enqueueOutboxEvent(
    sagaId: string,
    tenantId: string,
    eventType: string,
    payload: Record<string, unknown>
  ): Promise<void> {
    await this.databaseService.query(
      "saga.runner.enqueue-outbox",
      `
        INSERT INTO outbox_events (event_id, aggregate_type, aggregate_id, event_type, schema_version, payload, status, next_attempt_at)
        VALUES ($1::uuid, 'TENANT', $2::uuid, $3, 1, $4::jsonb, 'PUBLISHED', now())
      `,
      [randomUUID(), tenantId, eventType, { ...payload, saga_id: sagaId }]
    );
  }

  private async appendAuditLog(
    tenantId: string,
    saga: SagaRow,
    context: Record<string, unknown>
  ): Promise<void> {
    try {
      await this.postJSON(requiredEnv("AUDIT_HTTP_URL"), "/internal/audit/logs", {
        tenant_id: tenantId,
        actor_user_id: null,
        action: "TENANT_ONBOARDING_COMPLETED",
        entity_type: "tenant",
        entity_id: tenantId,
        metadata: {
          saga_id: saga.id,
          tenant_slug: stringField(context, "tenant_slug")
        },
        correlation_id: stringField(context, "idempotency_key"),
        trace_id: ""
      });
    } catch (error) {
      this.logger.warn(
        JSON.stringify({
          service: "saga-orchestrator",
          component: "tenant-onboarding-runner",
          message: "audit append failed after outbox enqueue",
          error: error instanceof Error ? error.message : "unknown error"
        })
      );
    }
  }

  private async appendSagaEvent(
    sagaId: string,
    eventType: string,
    payload: Record<string, unknown>,
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "saga.runner.append-event",
      `
        INSERT INTO saga_events (saga_instance_id, event_type, payload)
        VALUES ($1::uuid, $2, $3::jsonb)
      `,
      [sagaId, eventType, payload],
      executor
    );
  }

  private async postJSON(
    baseURL: string,
    path: string,
    body: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const response = await fetch(`${baseURL.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Service-Token": process.env.INTERNAL_API_TOKEN ?? "cloudtenants-internal-token"
      },
      body: JSON.stringify(body)
    });
    const responseBody = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      throw new Error(`${path} returned ${response.status}: ${JSON.stringify(responseBody)}`);
    }
    return responseBody;
  }
}

function stringField(source: Record<string, unknown> | null | undefined, key: string): string {
  const value = source?.[key];
  return typeof value === "string" ? value : "";
}

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

function decryptSecret(value: string): string {
  const [ivRaw, tagRaw, ciphertextRaw] = value.split(".");
  if (!ivRaw || !tagRaw || !ciphertextRaw) {
    throw new Error("encrypted owner password is invalid");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivRaw, "base64url"));
  decipher.setAuthTag(Buffer.from(tagRaw, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextRaw, "base64url")),
    decipher.final()
  ]).toString("utf8");
}

function encryptionKey(): Buffer {
  return createHash("sha256")
    .update(process.env.SAGA_PAYLOAD_ENCRYPTION_KEY ?? "cloudtenants-local-saga-payload-key")
    .digest();
}

function maxStepAttempts(): number {
  return Number.parseInt(process.env.SAGA_MAX_STEP_ATTEMPTS ?? "3", 10);
}

function retryDelayMs(): number {
  return Number.parseInt(process.env.SAGA_STEP_RETRY_DELAY_MS ?? "1000", 10);
}

function pollIntervalMs(): number {
  return Number.parseInt(process.env.SAGA_WORKER_POLL_INTERVAL_MS ?? "1000", 10);
}
