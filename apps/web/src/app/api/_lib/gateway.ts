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

export function jsonError(status: number, code: string, message: string, correlationId = "web") {
  return NextResponse.json(
    {
      code,
      message,
      correlation_id: correlationId
    },
    { status }
  );
}

export async function gatewayErrorResponse(response: Response, fallbackCode: string, fallbackMessage: string) {
  const gatewayError = await readJson<GatewayError>(response).catch(() => null);
  const normalizedError = normalizeGatewayError(response.status, gatewayError, fallbackCode, fallbackMessage);
  return jsonError(normalizedError.status, normalizedError.code, normalizedError.message, normalizedError.correlationId);
}

export function authHeaders(token: string, extra?: HeadersInit): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    ...extra
  };
}

export async function readJson<T>(response: Response) {
  return (await response.json()) as T;
}

function shouldUseSecureCookies(request?: NextRequest | Request) {
  if (process.env.AUTH_COOKIE_SECURE === "true") {
    return true;
  }

  if (process.env.AUTH_COOKIE_SECURE === "false") {
    return false;
  }

  if (!request) {
    return false;
  }

  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0]?.trim().toLowerCase() === "https";
  }

  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function setSessionCookie(response: NextResponse, token: string, request?: NextRequest | Request) {
  response.cookies.set(sessionCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(request),
    path: "/",
    maxAge: 60 * 60 * 8
  });
}

export function setRefreshCookie(response: NextResponse, token: string, request?: NextRequest | Request) {
  response.cookies.set(refreshCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(request),
    path: "/",
    maxAge: 60 * 60 * 24 * 7
  });
}

export function clearSessionCookie(response: NextResponse, request?: NextRequest | Request) {
  response.cookies.set(sessionCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(request),
    path: "/",
    maxAge: 0
  });
  response.cookies.set(refreshCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(request),
    path: "/",
    maxAge: 0
  });
}

function normalizeGatewayError(status: number, gatewayError: GatewayError | null, fallbackCode: string, fallbackMessage: string) {
  const code = gatewayError?.code ?? fallbackCode;
  const message = gatewayError?.message ?? fallbackMessage;
  const correlationId = gatewayError?.correlation_id ?? "web";

  if (status === 501 || code === "NOT_IMPLEMENTED" || /not implemented yet/i.test(message)) {
    return {
      status: 503,
      code: "API_RUNTIME_STALE",
      message: "The running API containers are outdated. Rebuild them with make docker-build-api and recreate them with make dev-recreate-api.",
      correlationId
    };
  }

  if (code === "SCHEMA_MIGRATION_REQUIRED") {
    return {
      status: 503,
      code,
      message,
      correlationId
    };
  }

  return {
    status,
    code,
    message,
    correlationId
  };
}
