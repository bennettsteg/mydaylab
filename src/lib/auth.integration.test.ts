import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createAccount, disableAccount, setPassword } from "@/lib/accounts/store";
import { prisma } from "@/lib/db";
import { verifySession } from "@/lib/session";
import { login } from "@/server-actions/auth-actions";

// Live-database tests of signing in through the real Auth.js route handlers (what
// /api/auth/[...nextauth] serves) and through the login form's server action, with accounts made
// by the same functions the CLI uses. Only Next's per-request scope is stood in for.

const ACTION_SECRET = vi.hoisted(() => "action-test-secret-action-test-secret");
const request = vi.hoisted(() => {
  // Auth.js reads these as it is imported, so they are set before the imports above run.
  process.env.AUTH_SECRET = "action-test-secret-action-test-secret";
  process.env.AUTH_URL = "http://localhost:3000";
  return { headers: new Headers() };
});
vi.mock("next/headers", () => ({
  headers: async () => request.headers,
  cookies: async () => ({ set: () => {} }),
}));

const ORIGIN = "http://localhost:3000";
const RUN = `${process.pid}-${Date.now()}`;
const OWNER = `login-owner-${RUN}`;
const DISABLED = `login-disabled-${RUN}`;

let addresses = 0;
/** An address nothing else has tried from, so one test's failures don't slow another's. */
const newIp = () => `login-${RUN}-${++addresses}`;

/** The header the tunnel adds to say whom a request came from. */
const from = (ip: string | null): Record<string, string> =>
  ip ? { "cf-connecting-ip": ip } : {};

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

/** Posts to the credentials callback the way a browser would (CSRF token included). */
async function submitLogin(
  handlers: Handlers,
  username: string,
  password: string,
  ip: string | null = newIp(),
) {
  const csrf = await handlers.GET(new NextRequest(`${ORIGIN}/api/auth/csrf`));
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };

  const response = await handlers.POST(
    new NextRequest(`${ORIGIN}/api/auth/callback/credentials`, {
      method: "POST",
      headers: {
        cookie: cookieHeader(csrf),
        "content-type": "application/x-www-form-urlencoded",
        ...from(ip),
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

/** Submits the /login form's server action: "signed in", or the message it shows. */
async function submitForm(username: string, password: string, ip: string) {
  request.headers = new Headers({ host: "localhost:3000", ...from(ip) });
  const form = new FormData();
  form.set("username", username);
  form.set("password", password);
  try {
    return (await login({ error: null, username: "" }, form)).error;
  } catch (error) {
    // Success is Next's redirect.
    if (!String((error as { digest?: string }).digest).startsWith("NEXT_REDIRECT")) throw error;
    return "signed in";
  }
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
  await prisma.loginFailure.deleteMany({
    where: { OR: [{ ip: { startsWith: `login-${RUN}-` } }, { ip: "unknown" }] },
  });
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

const REFUSED = `${ORIGIN}/login?error=CredentialsSignin&code=credentials`;
const WRONG = "Incorrect username or password.";

/** Five failed logins from one address, against five usernames that don't exist. */
async function useUpAddress(ip: string | null) {
  for (let i = 0; i < 5; i++) {
    await submitLogin(handlers, `guess-${RUN}-${i}`, "correct horse", ip);
  }
}

describe("limiting login attempts", () => {
  beforeAll(async () => {
    // The form's action holds the auth.ts imported above, so match its secret.
    handlers = await startAuth(ACTION_SECRET);
  });

  it("counts a direct post against its CF-Connecting-IP, refusing like a wrong password", async () => {
    const ip = newIp();
    await useUpAddress(ip);

    const blocked = await submitLogin(handlers, OWNER, "battery staple", ip);

    expect(blocked.location).toBe(REFUSED);
    expect(blocked.sessionCookie).toBeUndefined();
    expect((await submitLogin(handlers, OWNER, "battery staple")).sessionCookie).toBeDefined();
  });

  it("counts the login form against the same address", async () => {
    const ip = newIp();
    expect(await submitForm(OWNER, "battery staple", newIp())).toBe("signed in");
    for (let i = 0; i < 5; i++) {
      expect(await submitForm(`guess-${RUN}-${i}`, "correct horse", ip)).toBe(WRONG);
    }

    expect(await submitForm(OWNER, "battery staple", ip)).toBe(WRONG);
    // One count for both ways in.
    expect((await submitLogin(handlers, OWNER, "battery staple", ip)).location).toBe(REFUSED);
  });

  it("counts requests without the header together, as one address", async () => {
    await prisma.loginFailure.deleteMany({ where: { ip: "unknown" } });
    await useUpAddress(null);

    const blocked = await submitLogin(handlers, OWNER, "battery staple", null);

    expect(blocked.location).toBe(REFUSED);
  });

  it("denies a username after 20 failures from anywhere, but leaves its sessions alone", async () => {
    const { sessionCookie } = await submitLogin(handlers, OWNER, "battery staple");
    for (let i = 0; i < 20; i++) await submitLogin(handlers, OWNER, "wrong horse");

    expect((await submitLogin(handlers, OWNER, "battery staple")).location).toBe(REFUSED);

    request.headers = new Headers({ host: "localhost:3000", cookie: sessionCookie! });
    expect(await verifySession()).toBe((await readSession(handlers, sessionCookie!))!.user!.id);
  }, 30_000);

  it("denies the login when the limiter's storage is unavailable", async () => {
    // Auth.js logs the failure as an error; that is the expected path here.
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const down = vi
      .spyOn(prisma.loginFailure, "findMany")
      .mockRejectedValue(new Error("database unreachable"));
    try {
      expect(await submitForm(DISABLED, "correct horse", newIp())).toBe(
        "Sign-in failed. Try again.",
      );
      const direct = await submitLogin(handlers, DISABLED, "correct horse");
      expect(direct.sessionCookie).toBeUndefined();
      expect(direct.location).toContain("error=");
      expect(down).toHaveBeenCalled();
    } finally {
      down.mockRestore();
      log.mockRestore();
    }
  });
});
