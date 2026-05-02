import { Module } from "@nestjs/common";
import { PrismaService } from "../infrastructure/prisma/prisma.service";
import { TenantOnboardingWorkflow } from "./tenant-onboarding.workflow";

@Module({
  providers: [PrismaService, TenantOnboardingWorkflow],
  exports: [TenantOnboardingWorkflow]
})
export class AppModule {}
