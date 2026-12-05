import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createAccount, disableAccount, setPassword } from "@/lib/accounts/store";
import { prisma } from "@/lib/db";

// Live-database tests of signing in through the real Auth.js route handlers (what
// /api/auth/[...nextauth] serves), with accounts made by the same functions the CLI uses.

const ORIGIN = "http://localhost:3000";
const RUN = `${process.pid}-${Date.now()}`;
const OWNER = `login-owner-${RUN}`;
const DISABLED = `login-disabled-${RUN}`;

/** Loads auth.ts afresh, as a server started with this AUTH_SECRET would. */
async function startAuth(secret: string) {
  vi.stubEnv("AUTH_SECRET", secret);
  vi.stubEnv("AUTH_URL", ORIGIN);
  vi.resetModules();
  const { handlers } = await import("@/lib/auth");
  return handlers;
}

type Handlers = Awaited<ReturnType<typeof startAuth>>;

const cookieHeader = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");

/** Submits the credentials form the way a browser would (CSRF token included). */
async function submitLogin(handlers: Handlers, username: string, password: string) {
  const csrf = await handlers.GET(new NextRequest(`${ORIGIN}/api/auth/csrf`));
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };

  const response = await handlers.POST(
    new NextRequest(`${ORIGIN}/api/auth/callback/credentials`, {
      method: "POST",
      headers: {
        cookie: cookieHeader(csrf),
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ csrfToken, username, password, callbackUrl: `${ORIGIN}/` }),
    }),
  );

  return {
    location: response.headers.get("location"),
    sessionCookie: response.headers
      .getSetCookie()
      .map((cookie) => cookie.split(";")[0])
      .find((cookie) => cookie.startsWith("authjs.session-token=")),
  };
}

async function readSession(handlers: Handlers, cookie: string) {
  const response = await handlers.GET(
    new NextRequest(`${ORIGIN}/api/auth/session`, { headers: { cookie } }),
  );
  return (await response.json()) as { user?: { id: string; sessionVersion: number } } | null;
}

let handlers: Handlers;

beforeAll(async () => {
  await createAccount(OWNER, "correct horse");
  // A password change before signing in, so a hard-coded sessionVersion of 0 would show.
  await setPassword(OWNER, "battery staple");
  await createAccount(DISABLED, "correct horse");
  await disableAccount(DISABLED);
  handlers = await startAuth("first-test-secret-first-test-secret");
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { username: { in: [OWNER, DISABLED] } } });
  await prisma.$disconnect();
  vi.unstubAllEnvs();
});

describe("signing in with a username and password", () => {
  it("establishes a session carrying the user's id and current sessionVersion", async () => {
    const login = await submitLogin(handlers, OWNER, "battery staple");

    expect(login.location).toBe(`${ORIGIN}/`);
    const session = await readSession(handlers, login.sessionCookie!);
    const user = await prisma.user.findUniqueOrThrow({ where: { username: OWNER } });
    expect(session?.user).toMatchObject({ id: user.id, sessionVersion: 1 });
    // Stateless (jwt strategy): nothing is stored server-side.
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it("answers a wrong password, an unknown username and a disabled account identically", async () => {
    const wrongPassword = await submitLogin(handlers, OWNER, "correct horse");
    const unknownUsername = await submitLogin(handlers, `nobody-${RUN}`, "correct horse");
    const disabled = await submitLogin(handlers, DISABLED, "correct horse");

    expect(wrongPassword.location).toBe(`${ORIGIN}/login?error=CredentialsSignin&code=credentials`);
    expect(unknownUsername).toEqual(wrongPassword);
    expect(disabled).toEqual(wrongPassword);
    expect(wrongPassword.sessionCookie).toBeUndefined();
  });

  it("drops every existing session when AUTH_SECRET changes", async () => {
    const { sessionCookie } = await submitLogin(handlers, OWNER, "battery staple");
    expect((await readSession(handlers, sessionCookie!))?.user).toBeDefined();

    const restarted = await startAuth("second-test-secret-second-test-secret");
    // Auth.js logs the undecryptable token as an error; that is the expected path here.
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await readSession(restarted, sessionCookie!)).toBeNull();
    log.mockRestore();
  });
});
