import { NextResponse } from "next/server";
import { registerCompanySchema } from "@/features/auth/schemas/auth.schemas";
import type { RegisterCompanyResponse } from "@/features/auth/types";
import { createIdempotencyKey } from "@/shared/api/idempotency";
import type { GatewayError } from "../../_lib/gateway";
import { gatewayFetch, jsonError, readJson, shouldUseDemoFallback } from "../../_lib/gateway";

export async function POST(request: Request) {
  const payload = registerCompanySchema.safeParse(await request.json().catch(() => null));

  if (!payload.success) {
    return jsonError(400, "VALIDATION_ERROR", payload.error.issues[0]?.message ?? "Invalid registration request.");
  }

  try {
    const gatewayResponse = await gatewayFetch("/auth/register-company", {
      method: "POST",
      headers: {
        "Idempotency-Key": createIdempotencyKey("register-company")
      },
      body: JSON.stringify(payload.data)
    });

    if (gatewayResponse.ok) {
      const response = await readJson<Omit<RegisterCompanyResponse, "source">>(gatewayResponse);
      return NextResponse.json({ ...response, source: "api" });
    }

    if (!shouldUseDemoFallback(gatewayResponse.status)) {
      const gatewayError = await readJson<GatewayError>(gatewayResponse).catch(() => null);
      return jsonError(
        gatewayResponse.status,
        gatewayError?.code ?? "REGISTER_FAILED",
        gatewayError?.message ?? "Company registration could not be completed."
      );
    }
  } catch {
    if (!shouldUseDemoFallback()) {
      return jsonError(503, "GATEWAY_UNAVAILABLE", "Registration service is unavailable.");
    }
  }

  return jsonError(503, "GATEWAY_UNAVAILABLE", "Registration service is unavailable.");
}
