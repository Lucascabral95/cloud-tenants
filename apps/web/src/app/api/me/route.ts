import { NextResponse, type NextRequest } from "next/server";
import type { Session } from "@/features/auth/types";
import { demoSession } from "@/shared/api/demo-data";
import { gatewayFetch, getToken, isDemoToken, jsonError, readJson, shouldUseDemoFallback } from "../_lib/gateway";

type GatewayMeResponse = Omit<Session, "source">;

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  if (isDemoToken(token)) {
    return NextResponse.json(demoSession);
  }

  try {
    const gatewayResponse = await gatewayFetch("/me", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (gatewayResponse.ok) {
      const session = await readJson<GatewayMeResponse>(gatewayResponse);
      return NextResponse.json({ ...session, source: "api" });
    }

    if (shouldUseDemoFallback(gatewayResponse.status)) {
      return NextResponse.json(demoSession);
    }

    return jsonError(gatewayResponse.status, "ME_FAILED", "Could not load current identity.");
  } catch {
    if (shouldUseDemoFallback()) {
      return NextResponse.json(demoSession);
    }

    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
