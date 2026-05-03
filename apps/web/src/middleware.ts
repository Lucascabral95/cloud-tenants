import { NextResponse, type NextRequest } from "next/server";

const sessionCookieName = "ct_access_token";
const refreshCookieName = "ct_refresh_token";
const publicAuthRoutes = ["/auth/login", "/auth/register"];
const privateRoutes = ["/dashboard", "/projects", "/usage", "/billing", "/audit"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get(sessionCookieName)?.value || request.cookies.get(refreshCookieName)?.value);

  if (pathname === "/auth-register") {
    return redirectTo(request, "/auth/register", 308);
  }

  if (pathname === "/") {
    return redirectTo(request, hasSession ? "/dashboard" : "/auth/login");
  }

  if (hasSession && publicAuthRoutes.some((route) => pathname.startsWith(route))) {
    return redirectTo(request, "/dashboard");
  }

  if (!hasSession && privateRoutes.some((route) => pathname.startsWith(route))) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/auth/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

function redirectTo(request: NextRequest, pathname: string, status?: number) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  return NextResponse.redirect(url, status);
}

export const config = {
  matcher: [
    "/",
    "/auth-register",
    "/auth/:path*",
    "/dashboard/:path*",
    "/projects/:path*",
    "/usage/:path*",
    "/billing/:path*",
    "/audit/:path*"
  ]
};
