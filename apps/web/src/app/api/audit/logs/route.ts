import { NextResponse, type NextRequest } from "next/server";
import type { AuditLogsResponse } from "@/features/audit/api/audit.api";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../../_lib/gateway";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  try {
    const gatewayResponse = await gatewayFetch(`/audit/logs${request.nextUrl.search}`, {
      headers: authHeaders(token)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<AuditLogsResponse>(gatewayResponse));
    }

    if (gatewayResponse.status === 404) {
      return jsonError(
        503,
        "API_RUNTIME_STALE",
        "The running API containers are outdated. Rebuild them with make docker-build-api and recreate them with make dev-recreate-api."
      );
    }

    return gatewayErrorResponse(gatewayResponse, "AUDIT_FAILED", "Could not load audit logs.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
