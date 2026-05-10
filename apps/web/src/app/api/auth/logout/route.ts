import { NextResponse, type NextRequest } from "next/server";
import { clearSessionCookie, gatewayFetch, getRefreshToken, getToken } from "../../_lib/gateway";

export async function POST(request: NextRequest) {
  const token = getToken(request);
  const refreshToken = getRefreshToken(request);

  if (token && !token.startsWith("demo.")) {
    await gatewayFetch("/auth/logout", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(refreshToken ? { refresh_token: refreshToken } : {})
    }).catch(() => undefined);
  }

  const response = new NextResponse(null, { status: 204 });
  clearSessionCookie(response, request);
  return response;
}
