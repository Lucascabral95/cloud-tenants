import { NextResponse, type NextRequest } from "next/server";
import type { Tenant } from "@/features/auth/types";
import { demoSession } from "@/shared/api/demo-data";
import { gatewayFetch, getToken, isDemoToken, jsonError, readJson, shouldUseDemoFallback } from "../../_lib/gateway";

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  if (isDemoToken(token)) {
    return NextResponse.json(demoSession.tenant);
  }

  try {
    const gatewayResponse = await gatewayFetch("/tenants/current", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<Tenant>(gatewayResponse));
    }

    if (shouldUseDemoFallback(gatewayResponse.status)) {
      return NextResponse.json(demoSession.tenant);
    }

    return jsonError(gatewayResponse.status, "TENANT_FAILED", "Could not load current tenant.");
  } catch {
    if (shouldUseDemoFallback()) {
      return NextResponse.json(demoSession.tenant);
    }

    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
