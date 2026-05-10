import { NextResponse, type NextRequest } from "next/server";
import { clearSessionCookie } from "../../_lib/gateway";
import type { Session } from "@/features/auth/types";
import { gatewayFetch, getRefreshToken, getToken, readJson, setRefreshCookie, setSessionCookie } from "../../_lib/gateway";

type GatewayMeResponse = Omit<Session, "source">;

export async function GET(request: NextRequest) {
  const token = getToken(request);

  const session = token ? await fetchSession(token) : null;
  if (session) {
    return NextResponse.json({ ...session, source: "api" });
  }

  const refreshToken = getRefreshToken(request);
  if (!refreshToken) {
    const response = NextResponse.json(null);
    clearSessionCookie(response, request);
    return response;
  }

  try {
    const refreshResponse = await gatewayFetch("/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refresh_token: refreshToken })
    });
    if (!refreshResponse.ok) {
      const response = NextResponse.json(null);
      if (refreshResponse.status === 401) {
        clearSessionCookie(response, request);
      }
      return response;
    }

    const refreshed = await readJson<{ access_token: string; refresh_token: string }>(refreshResponse);
    const refreshedSession = await fetchSession(refreshed.access_token);
    if (!refreshedSession) {
      return NextResponse.json(null);
    }

    const response = NextResponse.json({ ...refreshedSession, source: "api" });
    setSessionCookie(response, refreshed.access_token, request);
    setRefreshCookie(response, refreshed.refresh_token, request);
    return response;
  } catch {
    return NextResponse.json(null);
  }
}

async function fetchSession(token: string): Promise<GatewayMeResponse | null> {
  try {
    const gatewayResponse = await gatewayFetch("/me", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (!gatewayResponse.ok) {
      return null;
    }

    return readJson<GatewayMeResponse>(gatewayResponse);
  } catch {
    return null;
  }
}
