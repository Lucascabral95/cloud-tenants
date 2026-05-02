import { Module } from "@nestjs/common";
import { AuthGrpcController } from "../../grpc/auth.grpc.controller";
import { AuthService } from "./auth.service";

@Module({
  controllers: [AuthGrpcController],
  providers: [AuthService],
  exports: [AuthService]
})
export class AuthModule {}
