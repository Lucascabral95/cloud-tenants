import { NextResponse, type NextRequest } from "next/server";
import type { Session } from "@/features/auth/types";
import { gatewayFetch, getToken, jsonError, readJson } from "../_lib/gateway";

type GatewayMeResponse = Omit<Session, "source">;

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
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

    return jsonError(gatewayResponse.status, "ME_FAILED", "Could not load current identity.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
