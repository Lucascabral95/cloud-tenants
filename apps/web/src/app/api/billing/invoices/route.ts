import { NextResponse, type NextRequest } from "next/server";
import type { BillingInvoicesResponse } from "@/features/billing/api/billing.api";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../../_lib/gateway";

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  try {
    const gatewayResponse = await gatewayFetch(`/billing/invoices${request.nextUrl.search}`, {
      headers: authHeaders(token)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<BillingInvoicesResponse>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "BILLING_INVOICES_FAILED", "Could not load billing invoices.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
