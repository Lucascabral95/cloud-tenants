import { NextResponse, type NextRequest } from "next/server";
import { clearSessionCookie, gatewayFetch, getRefreshToken, jsonError, readJson, setRefreshCookie, setSessionCookie } from "../../_lib/gateway";

export async function POST(request: NextRequest) {
  const refreshToken = getRefreshToken(request);
  if (!refreshToken) {
    const response = jsonError(401, "UNAUTHORIZED", "Refresh token is required.");
    clearSessionCookie(response, request);
    return response;
  }

  try {
    const gatewayResponse = await gatewayFetch("/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refresh_token: refreshToken })
    });

    if (!gatewayResponse.ok) {
      const response = jsonError(gatewayResponse.status, "REFRESH_FAILED", "Session could not be refreshed.");
      if (gatewayResponse.status === 401) {
        clearSessionCookie(response, request);
      }
      return response;
    }

    const refreshed = await readJson<{ access_token: string; refresh_token: string }>(gatewayResponse);
    const response = new NextResponse(null, { status: 204 });
    setSessionCookie(response, refreshed.access_token, request);
    setRefreshCookie(response, refreshed.refresh_token, request);
    return response;
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Session refresh is unavailable.");
  }
}
