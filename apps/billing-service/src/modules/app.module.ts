import { Module } from "@nestjs/common";
import { BillingModule } from "./billing/billing.module";
import { PrismaService } from "../infrastructure/prisma/prisma.service";

@Module({
  imports: [BillingModule],
  providers: [PrismaService]
})
export class AppModule {}
