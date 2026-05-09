import { Module } from "@nestjs/common";
import { HealthController } from "../health.controller";
import { DatabaseModule } from "../infrastructure/database/database.module";
import { BillingModule } from "./billing/billing.module";

@Module({
  imports: [DatabaseModule, BillingModule],
  controllers: [HealthController]
})
export class AppModule {}
