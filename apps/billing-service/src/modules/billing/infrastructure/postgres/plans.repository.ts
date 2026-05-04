import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import {
  BillingPlan,
  BillingPlanFeature,
  BillingPlanLimit,
  mapPlanFeatureRow,
  mapPlanLimitRow,
  mapPlanRow,
  PlanFeatureRow,
  PlanLimitRow,
  PlanRow
} from "./billing.mapper";
import {
  SELECT_ACTIVE_PLAN_BY_CODE_SQL,
  SELECT_ACTIVE_PLANS_SQL,
  SELECT_PLAN_FEATURES_BY_PLAN_CODE_SQL,
  SELECT_PLAN_LIMITS_BY_PLAN_CODE_SQL
} from "./billing.queries";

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

  async listActive(executor?: DatabaseExecutor): Promise<BillingPlan[]> {
    const result = await this.databaseService.query<PlanRow>(
      "billing.plans.list-active",
      SELECT_ACTIVE_PLANS_SQL,
      [],
      executor
    );

    return result.rows.map(mapPlanRow);
  }

  async listLimitsByPlanCode(planCode: string, executor?: DatabaseExecutor): Promise<BillingPlanLimit[]> {
    const result = await this.databaseService.query<PlanLimitRow>(
      "billing.plans.list-limits-by-plan-code",
      SELECT_PLAN_LIMITS_BY_PLAN_CODE_SQL,
      [planCode],
      executor
    );

    return result.rows.map(mapPlanLimitRow);
  }

  async listFeaturesByPlanCode(planCode: string, executor?: DatabaseExecutor): Promise<BillingPlanFeature[]> {
    const result = await this.databaseService.query<PlanFeatureRow>(
      "billing.plans.list-features-by-plan-code",
      SELECT_PLAN_FEATURES_BY_PLAN_CODE_SQL,
      [planCode],
      executor
    );

    return result.rows.map(mapPlanFeatureRow);
  }
}
