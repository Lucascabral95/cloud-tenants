import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import { BillingPlan, mapPlanRow, PlanRow } from "./billing.mapper";
import { SELECT_ACTIVE_PLAN_BY_CODE_SQL } from "./billing.queries";

@Injectable()
export class PlansRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findActiveByCode(code: string, executor?: DatabaseExecutor): Promise<BillingPlan | null> {
    const result = await this.databaseService.query<PlanRow>(
      "billing.plans.find-active-by-code",
      SELECT_ACTIVE_PLAN_BY_CODE_SQL,
      [code],
      executor
    );

    return result.rowCount === 0 ? null : mapPlanRow(result.rows[0]);
  }
}
