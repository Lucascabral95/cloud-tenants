import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { DatabaseService } from "./infrastructure/database/database.service";

@Controller()
export class HealthController {
  constructor(private readonly databaseService: DatabaseService) {}

  @Get("health")
  async health() {
    try {
      await this.databaseService.checkReadiness();
      return {
        status: "ok",
        service: "saga-orchestrator",
        database: {
          status: "up",
          ...this.databaseService.getPoolStats()
        }
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "database unavailable";
      throw new ServiceUnavailableException({
        status: "degraded",
        service: "saga-orchestrator",
        database: {
          status: "down",
          error: message,
          ...this.databaseService.getPoolStats()
        }
      });
    }
  }
}
