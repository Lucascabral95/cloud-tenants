import { NextResponse, type NextRequest } from "next/server";
import { clearSessionCookie, gatewayFetch, getToken } from "../../_lib/gateway";

export async function POST(request: NextRequest) {
  const token = getToken(request);

  if (token && !token.startsWith("demo.")) {
    await gatewayFetch("/auth/logout", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`
      }
    }).catch(() => undefined);
  }

  const response = new NextResponse(null, { status: 204 });
  clearSessionCookie(response);
  return response;
}
