import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/shared/config/env";

export const sessionCookieName = "ct_access_token";
export const refreshCookieName = "ct_refresh_token";

export type GatewayError = {
  code: string;
  message: string;
  correlation_id: string;
};

export async function gatewayFetch(path: string, init?: RequestInit) {
  return fetch(`${env.gatewayUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers
    },
    cache: "no-store"
  });
}

export function getToken(request: NextRequest) {
  return request.cookies.get(sessionCookieName)?.value ?? null;
}

export function getRefreshToken(request: NextRequest) {
  return request.cookies.get(refreshCookieName)?.value ?? null;
}

export function isDemoToken(token: string | null) {
  return Boolean(token?.startsWith("demo."));
}

export function shouldUseDemoFallback(status?: number) {
  return env.demoFallbackEnabled && (!status || status === 501 || status === 502 || status === 503 || status === 504);
}

export function jsonError(status: number, code: string, message: string) {
  return NextResponse.json(
    {
      code,
      message,
      correlation_id: "web"
    },
    { status }
  );
}

export async function readJson<T>(response: Response) {
  return (await response.json()) as T;
}

export function setSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(sessionCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8
  });
}

export function setRefreshCookie(response: NextResponse, token: string) {
  response.cookies.set(refreshCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(sessionCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0
  });
  response.cookies.set(refreshCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0
  });
}
