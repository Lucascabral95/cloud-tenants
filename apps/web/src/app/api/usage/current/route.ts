import { NextResponse, type NextRequest } from "next/server";
import type { UsageSummary } from "@/features/usage/api/usage.api";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../../_lib/gateway";

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  try {
    const gatewayResponse = await gatewayFetch("/usage/current", {
      headers: authHeaders(token)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<UsageSummary>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "USAGE_FAILED", "Could not load usage.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
