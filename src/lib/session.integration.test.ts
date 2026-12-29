import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import AssignmentsPage from "@/app/(dashboard)/assignments/page";
import LoginPage from "@/app/(auth)/login/page";
import { createAccount, disableAccount, enableAccount, setPassword } from "@/lib/accounts/store";
import { handlers } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { createLink } from "@/server-actions/student/link-actions";

// Live-database tests of the session guard: accounts made by the functions the CLI uses, cookies
// issued by the real Auth.js sign-in. Only Next's per-request scope is stood in for.

const request = vi.hoisted(() => {
  // Auth.js reads these as it is imported, so they are set before the imports above run.
  process.env.AUTH_SECRET = "guard-test-secret-guard-test-secret";
  process.env.AUTH_URL = "http://localhost:3000";
  return { headers: new Headers() };
});
vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const ORIGIN = "http://localhost:3000";
const RUN = `${process.pid}-${Date.now()}`;
const USERNAME = `guard-${RUN}`;
const PASSWORD = "correct horse";

const cookiesOf = (response: Response) =>
  response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]);

/** Signs in through the Auth.js route handlers and returns the session cookie. */
async function signInCookie(): Promise<string> {
  const csrf = await handlers.GET(new NextRequest(`${ORIGIN}/api/auth/csrf`));
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  const response = await handlers.POST(
    new NextRequest(`${ORIGIN}/api/auth/callback/credentials`, {
      method: "POST",
      headers: {
        cookie: cookiesOf(csrf).join("; "),
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ csrfToken, username: USERNAME, password: PASSWORD }),
    }),
  );
  return cookiesOf(response).find((cookie) => cookie.startsWith("authjs.session-token="))!;
}

/** The following calls run as a request carrying this cookie. */
function useCookie(cookie: string | null) {
  request.headers = new Headers({ host: "localhost:3000", ...(cookie ? { cookie } : {}) });
}

const toLogin = { digest: expect.stringMatching(/^NEXT_REDIRECT;\w+;\/login;/) };
const assignmentsPage = () => AssignmentsPage({ searchParams: Promise.resolve({}) });
const linkCount = (userId: string) => prisma.link.count({ where: { userId } });
const addLink = () => createLink({ name: "Portal", url: "example.edu" });

let userId: string;

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { username: USERNAME } });
  await createAccount(USERNAME, PASSWORD);
  userId = (await prisma.user.findUniqueOrThrow({ where: { username: USERNAME } })).id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { username: USERNAME } });
  await prisma.$disconnect();
});

describe("without a session", () => {
  beforeEach(() => useCookie(null));

  it("redirects a page to /login", async () => {
    await expect(assignmentsPage()).rejects.toMatchObject(toLogin);
  });

  it("rejects a server action before it writes anything", async () => {
    const before = await prisma.link.count();

    await expect(addLink()).rejects.toMatchObject(toLogin);

    expect(await prisma.link.count()).toBe(before);
  });

  it("creates no user row", async () => {
    const before = await prisma.user.count();

    await expect(requireUserId()).rejects.toMatchObject(toLogin);

    expect(await prisma.user.count()).toBe(before);
  });
});

describe("with a current session", () => {
  beforeEach(async () => useCookie(await signInCookie()));

  it("acts as the signed-in user", async () => {
    expect(await requireUserId()).toBe(userId);

    await addLink();

    expect(await linkCount(userId)).toBe(1);
    await expect(assignmentsPage()).resolves.toBeTruthy();
  });

  it("sends /login on to the dashboard", async () => {
    await expect(LoginPage()).rejects.toMatchObject({
      digest: expect.stringMatching(/^NEXT_REDIRECT;\w+;\/;/),
    });
  });
});

describe("a revoked session", () => {
  let cookie: string;

  beforeEach(async () => {
    cookie = await signInCookie();
    useCookie(cookie);
  });

  const revocations: [string, () => Promise<unknown>][] = [
    ["a password change", () => setPassword(USERNAME, PASSWORD)],
    ["disabling the account", () => disableAccount(USERNAME)],
    [
      "disabling and re-enabling the account",
      async () => {
        await disableAccount(USERNAME);
        await enableAccount(USERNAME);
      },
    ],
    // Without the version bump, so only the disabled flag can be what rejects it.
    [
      "the disabled flag alone",
      () => prisma.user.update({ where: { id: userId }, data: { disabled: true } }),
    ],
    [
      "a stale sessionVersion alone",
      () => prisma.user.update({ where: { id: userId }, data: { sessionVersion: 7 } }),
    ],
    ["deleting the account", () => prisma.user.delete({ where: { id: userId } })],
  ];

  it.each(revocations)("is rejected immediately after %s", async (_name, revoke) => {
    expect(await requireUserId()).toBe(userId);

    await revoke();

    await expect(requireUserId()).rejects.toMatchObject(toLogin);
    await expect(assignmentsPage()).rejects.toMatchObject(toLogin);
    await expect(addLink()).rejects.toMatchObject(toLogin);
    expect(await linkCount(userId)).toBe(0);
    // Not sent back to the dashboard from /login, which would loop.
    await expect(LoginPage()).resolves.toBeTruthy();
  });

  it("is replaced by signing in again", async () => {
    await setPassword(USERNAME, PASSWORD);

    useCookie(await signInCookie());

    expect(await requireUserId()).toBe(userId);
  });
});
