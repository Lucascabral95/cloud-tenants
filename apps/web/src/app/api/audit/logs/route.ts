import { NextResponse, type NextRequest } from "next/server";
import { getDemoAuditLogs, type AuditLog } from "@/shared/api/demo-data";
import { gatewayFetch, getToken, isDemoToken, jsonError, readJson, shouldUseDemoFallback } from "../../_lib/gateway";

type AuditLogsResponse = {
  items: AuditLog[];
};

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  if (isDemoToken(token)) {
    return NextResponse.json({ items: getDemoAuditLogs() });
  }

  try {
    const gatewayResponse = await gatewayFetch("/audit/logs", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<AuditLogsResponse>(gatewayResponse));
    }

    if (shouldUseDemoFallback(gatewayResponse.status)) {
      return NextResponse.json({ items: getDemoAuditLogs() });
    }

    return jsonError(gatewayResponse.status, "AUDIT_FAILED", "Could not load audit logs.");
  } catch {
    if (shouldUseDemoFallback()) {
      return NextResponse.json({ items: getDemoAuditLogs() });
    }

    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
