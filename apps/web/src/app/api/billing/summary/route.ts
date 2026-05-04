import { NextResponse, type NextRequest } from "next/server";
import type { BillingSummary } from "@/features/billing/api/billing.api";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../../_lib/gateway";

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  try {
    const gatewayResponse = await gatewayFetch("/billing/summary", {
      headers: authHeaders(token)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<BillingSummary>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "BILLING_SUMMARY_FAILED", "Could not load billing summary.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
