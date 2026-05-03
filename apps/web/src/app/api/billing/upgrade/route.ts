import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createIdempotencyKey } from "@/shared/api/idempotency";
import { gatewayFetch, getToken, isDemoToken, jsonError, readJson, shouldUseDemoFallback } from "../../_lib/gateway";

const upgradePlanSchema = z.object({
  target_plan_code: z.enum(["PRO", "ENTERPRISE"])
});

type UpgradeResponse = {
  saga_id: string;
  status: string;
};

export async function POST(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  const payload = upgradePlanSchema.safeParse(await request.json().catch(() => null));

  if (!payload.success) {
    return jsonError(400, "VALIDATION_ERROR", payload.error.issues[0]?.message ?? "Invalid plan upgrade request.");
  }

  if (isDemoToken(token)) {
    return NextResponse.json({ saga_id: crypto.randomUUID(), status: "RUNNING" });
  }

  try {
    const gatewayResponse = await gatewayFetch("/billing/upgrade", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Idempotency-Key": createIdempotencyKey("upgrade-plan")
      },
      body: JSON.stringify(payload.data)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<UpgradeResponse>(gatewayResponse), { status: 202 });
    }

    if (shouldUseDemoFallback(gatewayResponse.status)) {
      return NextResponse.json({ saga_id: crypto.randomUUID(), status: "RUNNING" });
    }

    return jsonError(gatewayResponse.status, "UPGRADE_FAILED", "Could not start plan upgrade.");
  } catch {
    if (shouldUseDemoFallback()) {
      return NextResponse.json({ saga_id: crypto.randomUUID(), status: "RUNNING" });
    }

    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
