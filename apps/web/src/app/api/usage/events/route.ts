import { NextResponse, type NextRequest } from "next/server";
import type { UsageEventsResponse } from "@/features/usage/api/usage.api";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../../_lib/gateway";

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  try {
    const gatewayResponse = await gatewayFetch(`/usage/events${request.nextUrl.search}`, {
      headers: authHeaders(token)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<UsageEventsResponse>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "USAGE_EVENTS_FAILED", "Could not load usage events.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
