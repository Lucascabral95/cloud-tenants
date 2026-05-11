import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DatabaseExecutor } from "../../../../infrastructure/database/database.types";
import { BillingInvoice, InvoiceRow, mapInvoiceRow } from "./billing.mapper";
import {
  INSERT_INVOICE_SQL,
  SELECT_RECENT_INVOICES_BY_TENANT_SQL,
  UPSERT_PROVIDER_INVOICE_SQL
} from "./billing.queries";
import { translateBillingStorageError } from "./billing.errors";

@Injectable()
export class InvoicesRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async createInvoice(
    input: {
      tenantId: string;
      subscriptionId: string;
      number: string;
      currency: string;
      status: string;
      amountCents: number;
      subtotalCents: number;
      taxCents: number;
      totalCents: number;
      dueAt: Date | null;
      paidAt: Date | null;
    },
    executor: DatabaseExecutor
  ): Promise<BillingInvoice> {
    try {
      const result = await this.databaseService.query<InvoiceRow>(
        "billing.invoices.insert",
        INSERT_INVOICE_SQL,
        [
          input.tenantId,
          input.subscriptionId,
          input.number,
          input.currency,
          input.status,
          input.amountCents,
          input.subtotalCents,
          input.taxCents,
          input.totalCents,
          input.dueAt,
          input.paidAt
        ],
        executor
      );

      return mapInvoiceRow(result.rows[0]);
    } catch (error) {
      throw translateBillingStorageError(error);
    }
  }

  async listRecentByTenantId(
    tenantId: string,
    pageSize = 10,
    executor?: DatabaseExecutor
  ): Promise<BillingInvoice[]> {
    const result = await this.databaseService.query<InvoiceRow>(
      "billing.invoices.list-recent-by-tenant",
      SELECT_RECENT_INVOICES_BY_TENANT_SQL,
      [tenantId, pageSize],
      executor
    );

    return result.rows.map(mapInvoiceRow);
  }

  async upsertProviderInvoice(
    input: {
      tenantId: string;
      subscriptionId: string | null;
      number: string;
      currency: string;
      status: string;
      amountCents: number;
      subtotalCents: number;
      taxCents: number;
      totalCents: number;
      issuedAt: Date;
      dueAt: Date | null;
      paidAt: Date | null;
      providerInvoiceId: string;
    },
    executor: DatabaseExecutor
  ): Promise<BillingInvoice> {
    const result = await this.databaseService.query<InvoiceRow>(
      "billing.invoices.upsert-provider-invoice",
      UPSERT_PROVIDER_INVOICE_SQL,
      [
        input.tenantId,
        input.subscriptionId,
        input.number,
        input.currency,
        input.status,
        input.amountCents,
        input.subtotalCents,
        input.taxCents,
        input.totalCents,
        input.issuedAt,
        input.dueAt,
        input.paidAt,
        input.providerInvoiceId
      ],
      executor
    );

    return mapInvoiceRow(result.rows[0]);
  }
}
