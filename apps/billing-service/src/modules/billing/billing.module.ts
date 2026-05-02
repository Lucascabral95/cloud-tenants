import { Module } from "@nestjs/common";
import { BillingGrpcController } from "../../grpc/billing.grpc.controller";
import { BillingService } from "./billing.service";

@Module({
  controllers: [BillingGrpcController],
  providers: [BillingService],
  exports: [BillingService]
})
export class BillingModule {}
