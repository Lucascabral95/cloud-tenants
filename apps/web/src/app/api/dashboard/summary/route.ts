import { NextResponse, type NextRequest } from "next/server";
import type { DashboardSummary } from "@/features/dashboard/api/dashboard.api";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../../_lib/gateway";

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  try {
    const gatewayResponse = await gatewayFetch("/dashboard/summary", {
      headers: authHeaders(token)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<DashboardSummary>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "DASHBOARD_FAILED", "Could not load dashboard summary.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
