import { NextResponse } from "next/server";
import { loginSchema } from "@/features/auth/schemas/auth.schemas";
import type { Session, User } from "@/features/auth/types";
import { demoAccessToken, demoSession } from "@/shared/api/demo-data";
import { gatewayFetch, jsonError, readJson, setSessionCookie, shouldUseDemoFallback } from "../../_lib/gateway";

type GatewayLoginResponse = {
  access_token: string;
  user: User;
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
        tenant: {
          id: "00000000-0000-4000-8000-000000000010",
          slug: payload.data.tenant_slug,
          name: payload.data.tenant_slug,
          status: "ACTIVE"
        },
        roles: ["OWNER"]
      };
      const response = NextResponse.json(session);
      setSessionCookie(response, loginResponse.access_token);
      return response;
    }

    if (!shouldUseDemoFallback(gatewayResponse.status)) {
      return jsonError(gatewayResponse.status, "LOGIN_FAILED", "Email, workspace or password is invalid.");
    }
  } catch {
    if (!shouldUseDemoFallback()) {
      return jsonError(503, "GATEWAY_UNAVAILABLE", "Authentication service is unavailable.");
    }
  }

  const response = NextResponse.json(demoSession);
  setSessionCookie(response, demoAccessToken);
  return response;
}
