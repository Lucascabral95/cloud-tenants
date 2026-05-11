import { NextResponse, type NextRequest } from "next/server";
import type { PortalSessionResponse } from "@/features/billing/api/billing.api";
import { createIdempotencyKey } from "@/shared/api/idempotency";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../../_lib/gateway";

export async function POST(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  try {
    const gatewayResponse = await gatewayFetch("/billing/portal", {
      method: "POST",
      headers: authHeaders(token, {
        "Idempotency-Key": createIdempotencyKey("billing-portal")
      })
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<PortalSessionResponse>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "PORTAL_FAILED", "Could not open Stripe Customer Portal.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
