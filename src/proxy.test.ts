import { NextRequest, type NextFetchEvent } from "next/server";
import { encode } from "next-auth/jwt";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { GET as health } from "@/app/api/health/route";

const ORIGIN = "http://localhost:3000";
const SECRET = "proxy-test-secret-proxy-test-secret";

beforeAll(() => {
  vi.stubEnv("AUTH_SECRET", SECRET);
  vi.stubEnv("AUTH_URL", ORIGIN);
});

afterAll(() => {
  vi.unstubAllEnvs();
});

/** Runs a request through the proxy the way Next would. */
async function run(path: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
  const { proxy } = await import("@/proxy");
  return proxy(new NextRequest(`${ORIGIN}${path}`, init), {} as NextFetchEvent);
}

/** NextResponse.next(): the request carries on to the route. */
const passedThrough = (response: Response) => response.headers.get("x-middleware-next") === "1";

const COOKIE = "authjs.session-token";

/** A session cookie as signing in would set it. */
async function sessionCookie({ secret = SECRET, maxAge = 3600 } = {}) {
  const token = await encode({
    token: { sub: "some-user", sessionVersion: 0 },
    secret,
    salt: COOKIE,
    maxAge,
  });
  return `${COOKIE}=${token}`;
}

describe("proxy without a session", () => {
  it.each(["/", "/assignments", "/courses/abc", "/settings", "/no-such-page", "/login/extra"])(
    "redirects the page request %s to /login",
    async (path) => {
      const response = await run(path);

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(`${ORIGIN}/login`);
    },
  );

  it.each([
    ["an API path", "/api/anything", {}],
    ["a server action", "/assignments", { method: "POST", headers: { "next-action": "abc" } }],
    ["a form post", "/links", { method: "POST" }],
  ])("answers 401 to %s", async (_name, path, init) => {
    const response = await run(path, init);

    expect(response.status).toBe(401);
    expect(response.headers.get("location")).toBeNull();
  });

  it.each([
    "/login",
    "/api/auth/csrf",
    "/api/auth/callback/credentials",
    "/api/health",
    "/sw.js",
    "/manifest.webmanifest",
    "/offline.html",
    "/favicon.ico",
    "/icons/icon-192.png",
    // The login page's own scripts, styles and fonts.
    "/_next/static/chunks/main.js",
  ])("lets %s through", async (path) => {
    expect(passedThrough(await run(path))).toBe(true);
  });

  it("serves the health check itself", async () => {
    const response = await health();

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("ok");
  });
});

describe("proxy with a session token", () => {
  it("lets pages and server actions through", async () => {
    const cookie = await sessionCookie();

    expect(passedThrough(await run("/assignments", { headers: { cookie } }))).toBe(true);
    expect(
      passedThrough(await run("/assignments", { method: "POST", headers: { cookie } })),
    ).toBe(true);
  });

  it("re-issues the cookie on a page load, so an app in use doesn't expire", async () => {
    const response = await run("/", { headers: { cookie: await sessionCookie() } });

    expect(response.headers.getSetCookie().join()).toContain(`${COOKIE}=`);
  });

  it("sets no cookie on other requests, which would compete with signing out", async () => {
    const cookie = await sessionCookie();

    const response = await run("/settings", { method: "POST", headers: { cookie } });

    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it.each([
    ["expired", { maxAge: -60 }],
    ["encrypted with another secret", { secret: "other-secret-other-secret-other-secret" }],
  ])("treats a token that is %s as no session", async (_name, options) => {
    // Auth.js logs the unreadable token as an error; that is the expected path here.
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await run("/", { headers: { cookie: await sessionCookie(options) } });

    expect(response.headers.get("location")).toBe(`${ORIGIN}/login`);
    log.mockRestore();
  });

  it("denies the request when Auth.js has no secret to check it with", async () => {
    const cookie = await sessionCookie();
    vi.stubEnv("AUTH_SECRET", "");
    vi.resetModules();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await run("/", { headers: { cookie } });

    expect(passedThrough(response)).toBe(false);
    expect(response.headers.get("location")).toBe(`${ORIGIN}/login`);
    log.mockRestore();
    vi.stubEnv("AUTH_SECRET", SECRET);
    vi.resetModules();
  });
});
