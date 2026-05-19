import { Module } from "@nestjs/common";
import { HealthController } from "../health.controller";
import { DatabaseModule } from "../infrastructure/database/database.module";
import { IdempotencyRepository } from "./infrastructure/postgres/idempotency.repository";
import { OutboxRepository } from "./infrastructure/postgres/outbox.repository";
import { SagaAttemptsRepository } from "./infrastructure/postgres/saga-attempts.repository";
import { SagaCompensationsRepository } from "./infrastructure/postgres/saga-compensations.repository";
import { SagaEventsRepository } from "./infrastructure/postgres/saga-events.repository";
import { SagaInstancesRepository } from "./infrastructure/postgres/saga-instances.repository";
import { SagaStepsRepository } from "./infrastructure/postgres/saga-steps.repository";
import { SagaTimeoutsRepository } from "./infrastructure/postgres/saga-timeouts.repository";
import { TenantOnboardingController } from "./tenant-onboarding.controller";
import { TenantOnboardingRunner } from "./tenant-onboarding.runner";
import { TenantOnboardingWorkflow } from "./tenant-onboarding.workflow";

@Module({
  imports: [DatabaseModule],
  controllers: [HealthController, TenantOnboardingController],
  providers: [
    TenantOnboardingWorkflow,
    TenantOnboardingRunner,
    SagaInstancesRepository,
    SagaStepsRepository,
    SagaAttemptsRepository,
    SagaCompensationsRepository,
    SagaTimeoutsRepository,
    SagaEventsRepository,
    IdempotencyRepository,
    OutboxRepository
  ],
  exports: [TenantOnboardingWorkflow]
})
export class AppModule {}
