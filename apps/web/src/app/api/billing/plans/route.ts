import { NextResponse, type NextRequest } from "next/server";
import type { BillingPlansResponse } from "@/features/billing/api/billing.api";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../../_lib/gateway";

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  try {
    const gatewayResponse = await gatewayFetch("/billing/plans", {
      headers: authHeaders(token)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<BillingPlansResponse>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "BILLING_PLANS_FAILED", "Could not load billing plans.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
