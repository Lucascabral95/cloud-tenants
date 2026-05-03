import { NextResponse, type NextRequest } from "next/server";

const sessionCookieName = "ct_access_token";
const authRoutes = ["/auth/login", "/auth/register"];
const protectedRoutes = ["/dashboard", "/projects", "/usage", "/billing", "/audit"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get(sessionCookieName)?.value);

  if (pathname === "/") {
    return redirectTo(request, hasSession ? "/dashboard" : "/auth/login");
  }

  if (hasSession && authRoutes.some((route) => pathname.startsWith(route))) {
    return redirectTo(request, "/dashboard");
  }

  if (!hasSession && protectedRoutes.some((route) => pathname.startsWith(route))) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/auth/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

function redirectTo(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/", "/auth/:path*", "/dashboard/:path*", "/projects/:path*", "/usage/:path*", "/billing/:path*", "/audit/:path*"]
};
