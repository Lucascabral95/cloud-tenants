import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { UpgradePlanResponse } from "@/features/billing/api/billing.api";
import { createIdempotencyKey } from "@/shared/api/idempotency";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../../_lib/gateway";

const upgradePlanSchema = z.object({
  target_plan_code: z.enum(["PRO", "ENTERPRISE"])
});

export async function POST(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  const payload = upgradePlanSchema.safeParse(await request.json().catch(() => null));

  if (!payload.success) {
    return jsonError(400, "VALIDATION_ERROR", payload.error.issues[0]?.message ?? "Invalid plan upgrade request.");
  }

  try {
    const gatewayResponse = await gatewayFetch("/billing/upgrade", {
      method: "POST",
      headers: authHeaders(token, {
        "Idempotency-Key": createIdempotencyKey("upgrade-plan")
      }),
      body: JSON.stringify(payload.data)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<UpgradePlanResponse>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "UPGRADE_FAILED", "Could not complete the billing plan upgrade.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
