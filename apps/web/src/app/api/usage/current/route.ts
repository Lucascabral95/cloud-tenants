import { NextResponse, type NextRequest } from "next/server";
import { getDemoUsage, type UsageSummary } from "@/shared/api/demo-data";
import { gatewayFetch, getToken, isDemoToken, jsonError, readJson, shouldUseDemoFallback } from "../../_lib/gateway";

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  if (isDemoToken(token)) {
    return NextResponse.json(getDemoUsage());
  }

  try {
    const gatewayResponse = await gatewayFetch("/usage/current", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<UsageSummary>(gatewayResponse));
    }

    if (shouldUseDemoFallback(gatewayResponse.status)) {
      return NextResponse.json(getDemoUsage());
    }

    return jsonError(gatewayResponse.status, "USAGE_FAILED", "Could not load usage.");
  } catch {
    if (shouldUseDemoFallback()) {
      return NextResponse.json(getDemoUsage());
    }

    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
