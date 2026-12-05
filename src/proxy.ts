// Next 16's name for middleware.ts. It runs before every request.
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import type { NextAuthRequest } from "next-auth";

import { auth } from "@/lib/auth";

// Everything reachable without a session: signing in, the health check, and what installing the
// app needs. `/_next/static/` is the build's scripts, styles and fonts, which /login loads.
const PUBLIC_PATHS = new Set([
  "/login",
  "/api/health",
  "/sw.js",
  "/manifest.webmanifest",
  "/offline.html",
  "/favicon.ico",
]);
const PUBLIC_PREFIXES = ["/api/auth/", "/icons/", "/_next/static/"];

const isPublic = (pathname: string) =>
  PUBLIC_PATHS.has(pathname) || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));

const isPageLoad = (request: NextRequest) => request.method === "GET" || request.method === "HEAD";

// A coarse check: is there a session token this server issued that hasn't expired? It reads no
// database, so a revoked session passes here and is rejected by the guard in lib/session.ts.
const checkToken = auth((request: NextAuthRequest) => {
  // Not just `request.auth`: when Auth.js is misconfigured it is an error object, not null.
  if (request.auth?.user?.id) return NextResponse.next();

  // Server actions and API calls can't follow a redirect to a page.
  if (!isPageLoad(request) || request.nextUrl.pathname.startsWith("/api/")) {
    return new NextResponse("Sign in required", {
      status: 401,
      headers: { "content-type": "text/plain" },
    });
  }
  return NextResponse.redirect(new URL("/login", request.nextUrl));
});

export async function proxy(request: NextRequest, event: NextFetchEvent): Promise<Response> {
  if (isPublic(request.nextUrl.pathname)) return NextResponse.next();

  const response = (await checkToken(request, event as never)) as Response;
  // Auth.js re-issues the session cookie on each check. Page loads keep it, which is what makes
  // the expiry roll (server components can't set cookies). Other requests must not: a re-issued
  // cookie on the sign-out action's response would compete with the one that clears it.
  if (!isPageLoad(request)) response.headers.delete("set-cookie");
  return response;
}
