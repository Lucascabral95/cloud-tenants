import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { CheckoutSessionResponse } from "@/features/billing/api/billing.api";
import { createIdempotencyKey } from "@/shared/api/idempotency";
import {
  authHeaders,
  gatewayErrorResponse,
  getToken,
  jsonError,
  readJson,
} from "../../_lib/gateway";
import { sendCheckoutRequest } from "./checkout-request";

const checkoutSchema = z.object({
  target_plan_code: z.enum(["PRO", "ENTERPRISE"]),
});

export async function POST(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  const payload = checkoutSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!payload.success) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      payload.error.issues[0]?.message ?? "Invalid checkout request.",
    );
  }

  try {
    const requestInit = {
      method: "POST",
      headers: authHeaders(token, {
        "Idempotency-Key": createIdempotencyKey("billing-checkout"),
      }),
      body: JSON.stringify(payload.data),
    } satisfies RequestInit;

    const gatewayResponse = await sendCheckoutRequest(request, requestInit);

    if (gatewayResponse.ok) {
      return NextResponse.json(
        await readJson<CheckoutSessionResponse>(gatewayResponse),
      );
    }

    const upstreamError = await gatewayResponse
      .clone()
      .json()
      .catch(() => null);
    console.error("[billing.checkout] upstream request failed", {
      status: gatewayResponse.status,
      body: upstreamError,
    });

    return gatewayErrorResponse(
      gatewayResponse,
      "CHECKOUT_FAILED",
      "Could not start Stripe Checkout.",
    );
  } catch (error) {
    console.error("[billing.checkout] gateway request threw", {
      error: error instanceof Error ? error.message : "unknown error",
    });
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
