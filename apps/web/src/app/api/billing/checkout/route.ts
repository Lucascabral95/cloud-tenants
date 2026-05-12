import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { CheckoutSessionResponse } from "@/features/billing/api/billing.api";
import { createIdempotencyKey } from "@/shared/api/idempotency";
import {
  authHeaders,
  gatewayErrorResponse,
  gatewayFetch,
  getToken,
  jsonError,
  readJson,
} from "../../_lib/gateway";

const checkoutSchema = z.object({
  target_plan_code: z.enum(["PRO", "ENTERPRISE"]),
});

type CheckoutRouteRequest = Pick<NextRequest, "nextUrl">;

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

export function isLocalFrontendRequest(request: CheckoutRouteRequest): boolean {
  const hostname = request.nextUrl.hostname.toLowerCase();
  return hostname === "localhost" || hostname === "127.0.0.1";
}

export async function sendCheckoutRequest(
  request: CheckoutRouteRequest,
  requestInit: RequestInit,
): Promise<Response> {
  if (!isLocalFrontendRequest(request)) {
    return gatewayFetch("/billing/checkout", requestInit);
  }

  try {
    const localResponse = await fetch("http://localhost:8080/api/v1/billing/checkout", {
      ...requestInit,
      cache: "no-store",
    });

    if (localResponse.status !== 404) {
      return localResponse;
    }

    console.warn(
      "[billing.checkout] localhost gateway returned 404, retrying configured gateway",
    );
  } catch (error) {
    console.warn("[billing.checkout] localhost gateway is unavailable, retrying configured gateway", {
      error: error instanceof Error ? error.message : "unknown error",
    });
  }

  return gatewayFetch("/billing/checkout", requestInit);
}
