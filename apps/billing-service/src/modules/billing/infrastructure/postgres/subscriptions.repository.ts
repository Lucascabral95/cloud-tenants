import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import { BillingSubscription, mapSubscriptionRow, SubscriptionRow } from "./billing.mapper";
import {
  INSERT_SUBSCRIPTION_PLAN_HISTORY_SQL,
  INSERT_SUBSCRIPTION_SQL,
  SELECT_CURRENT_SUBSCRIPTION_BY_TENANT_SQL,
  UPDATE_SUBSCRIPTION_PLAN_SQL
} from "./billing.queries";
import { translateBillingStorageError } from "./billing.errors";

@Injectable()
export class SubscriptionsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findCurrentByTenantId(
    tenantId: string,
    executor?: DatabaseExecutor
  ): Promise<BillingSubscription | null> {
    const result = await this.databaseService.query<SubscriptionRow>(
      "billing.subscriptions.find-current-by-tenant",
      SELECT_CURRENT_SUBSCRIPTION_BY_TENANT_SQL,
      [tenantId],
      executor
    );

    return result.rowCount === 0 ? null : mapSubscriptionRow(result.rows[0]);
  }

  async createSubscription(
    input: {
      tenantId: string;
      planCode: string;
      status: string;
      billingCycle: string;
      currentPeriodEnd: Date;
    },
    executor: DatabaseExecutor
  ): Promise<BillingSubscription> {
    try {
      const result = await this.databaseService.query<SubscriptionRow>(
        "billing.subscriptions.insert",
        INSERT_SUBSCRIPTION_SQL,
        [input.tenantId, input.planCode, input.status, input.billingCycle, input.currentPeriodEnd],
        executor
      );

      return mapSubscriptionRow(result.rows[0]);
    } catch (error) {
      throw translateBillingStorageError(error);
    }
  }

  async updatePlan(
    input: {
      subscriptionId: string;
      newPlanCode: string;
      status: string;
      billingCycle: string;
      currentPeriodEnd: Date;
    },
    executor: DatabaseExecutor
  ): Promise<BillingSubscription> {
    try {
      const result = await this.databaseService.query<SubscriptionRow>(
        "billing.subscriptions.update-plan",
        UPDATE_SUBSCRIPTION_PLAN_SQL,
        [input.subscriptionId, input.newPlanCode, input.status, input.billingCycle, input.currentPeriodEnd],
        executor
      );

      return mapSubscriptionRow(result.rows[0]);
    } catch (error) {
      throw translateBillingStorageError(error);
    }
  }

  async recordPlanHistory(
    input: {
      tenantId: string;
      subscriptionId: string;
      oldPlanCode: string;
      newPlanCode: string;
      changeReason: string;
      changedBy: string;
      correlationId: string;
    },
    executor: DatabaseExecutor
  ): Promise<void> {
    await this.databaseService.query(
      "billing.subscriptions.insert-plan-history",
      INSERT_SUBSCRIPTION_PLAN_HISTORY_SQL,
      [
        input.tenantId,
        input.subscriptionId,
        input.oldPlanCode,
        input.newPlanCode,
        input.changeReason,
        input.changedBy,
        input.correlationId
      ],
      executor
    );
  }
}
