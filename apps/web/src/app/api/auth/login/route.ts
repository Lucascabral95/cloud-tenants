import { NextResponse } from "next/server";
import { loginSchema } from "@/features/auth/schemas/auth.schemas";
import type { Session, Tenant, User } from "@/features/auth/types";
import type { GatewayError } from "../../_lib/gateway";
import { gatewayFetch, jsonError, readJson, setRefreshCookie, setSessionCookie, shouldUseDemoFallback } from "../../_lib/gateway";

type GatewayLoginResponse = {
  access_token: string;
  refresh_token: string;
  user: User;
  tenant: Tenant;
  roles: string[];
};

export async function POST(request: Request) {
  const payload = loginSchema.safeParse(await request.json().catch(() => null));

  if (!payload.success) {
    return jsonError(400, "VALIDATION_ERROR", payload.error.issues[0]?.message ?? "Invalid login request.");
  }

  try {
    const gatewayResponse = await gatewayFetch("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload.data)
    });

    if (gatewayResponse.ok) {
      const loginResponse = await readJson<GatewayLoginResponse>(gatewayResponse);
      const session: Session = {
        source: "api",
        user: loginResponse.user,
        tenant: loginResponse.tenant,
        roles: loginResponse.roles
      };
      const response = NextResponse.json(session);
      setSessionCookie(response, loginResponse.access_token, request);
      setRefreshCookie(response, loginResponse.refresh_token, request);
      return response;
    }

    if (!shouldUseDemoFallback(gatewayResponse.status)) {
      const gatewayError = await readJson<GatewayError>(gatewayResponse).catch(() => null);
      return jsonError(
        gatewayResponse.status,
        gatewayError?.code ?? "LOGIN_FAILED",
        gatewayError?.message ?? "Email, workspace or password is invalid."
      );
    }
  } catch {
    if (!shouldUseDemoFallback()) {
      return jsonError(503, "GATEWAY_UNAVAILABLE", "Authentication service is unavailable.");
    }
  }

  return jsonError(503, "GATEWAY_UNAVAILABLE", "Authentication service is unavailable.");
}
