import { readdirSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { verifySession, requireUserId } from "@/lib/session";

// The token reader and the database are replaced, so these run without a database (as CI does).
// The same guard against real accounts and cookies is in session.integration.test.ts.

const { auth, findUser, signOut, queries } = vi.hoisted(() => ({
  auth: vi.fn(),
  findUser: vi.fn(),
  signOut: vi.fn(),
  queries: [] as string[],
}));

vi.mock("@/lib/auth", () => ({ auth, signOut, signIn: vi.fn(), handlers: {} }));
// Records any model that is touched, so "rejected before doing anything" can be asserted.
vi.mock("@/lib/db", () => ({
  prisma: new Proxy(
    {},
    {
      get: (_target, model) => {
        queries.push(String(model));
        return model === "user" ? { findUnique: findUser } : undefined;
      },
    },
  ),
}));

const toLogin = { digest: expect.stringMatching(/^NEXT_REDIRECT;\w+;\/login;/) };
const session = { user: { id: "owner-id", sessionVersion: 2 } };

beforeEach(() => {
  auth.mockReset().mockResolvedValue(session);
  findUser.mockReset().mockResolvedValue({ sessionVersion: 2, disabled: false });
  signOut.mockReset();
  queries.length = 0;
});

describe("the session guard", () => {
  it("accepts a session whose sessionVersion is the account's current one", async () => {
    expect(await requireUserId()).toBe("owner-id");
  });

  it.each([
    ["a stale sessionVersion", { sessionVersion: 3, disabled: false }],
    ["a disabled account", { sessionVersion: 2, disabled: true }],
    ["an account that no longer exists", null],
  ])("rejects %s", async (_name, user) => {
    findUser.mockResolvedValue(user);

    expect(await verifySession()).toBeNull();
    await expect(requireUserId()).rejects.toMatchObject(toLogin);
  });

  it("denies the request when the database check fails", async () => {
    findUser.mockRejectedValue(new Error("connect ECONNREFUSED"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await verifySession()).toBeNull();
    await expect(requireUserId()).rejects.toMatchObject(toLogin);

    log.mockRestore();
  });

  it("checks the database again on every call", async () => {
    await requireUserId();
    findUser.mockResolvedValue({ sessionVersion: 3, disabled: false });

    await expect(requireUserId()).rejects.toMatchObject(toLogin);
  });

  it("doesn't take an Auth.js error object for a session", async () => {
    auth.mockResolvedValue({ message: "There was a problem with the server configuration." });

    expect(await verifySession()).toBeNull();
    expect(queries).toEqual([]);
  });
});

// Found on disk, so a page or action added later is covered without being listed here.
const SRC = path.resolve(__dirname, "..");
const filesUnder = (dir: string, wanted: (name: string) => boolean) =>
  readdirSync(path.join(SRC, dir), { recursive: true, encoding: "utf8" })
    .filter((file) => wanted(path.basename(file)))
    .map((file) => path.join(dir, file).replaceAll("\\", "/"));

// Every page and layout in the route tree must call the guard: the Hub, Student and (once it
// exists) Fitness. The two that can't are the root layout, which wraps the public /login too, and
// the (auth) group, whose login page bounces signed-in visitors with verifySession() instead.
const pages = filesUnder("app", (name) => name === "page.tsx" || name === "layout.tsx").filter(
  (file) => file !== "app/layout.tsx" && !file.startsWith("app/(auth)/"),
);

const actionFiles = filesUnder("server-actions", (name) => name.endsWith(".ts"));
const actions = (
  await Promise.all(
    actionFiles.map(async (file) =>
      Object.entries(await import(path.join(SRC, file))).map(
        ([name, action]) => [name, action as (...args: unknown[]) => Promise<unknown>] as const,
      ),
    ),
  )
)
  .flat()
  // Signing in is how a session is made, so it is the one action that can't require one.
  .filter(([name]) => name !== "login");

describe("without a session", () => {
  beforeEach(() => auth.mockResolvedValue(null));

  it.each(pages)("%s redirects to /login without reading anything", async (file) => {
    const { default: Page } = await import(path.join(SRC, file));
    const props = { params: Promise.resolve({}), searchParams: Promise.resolve({}) };

    await expect(Page(props)).rejects.toMatchObject(toLogin);
    expect(queries).toEqual([]);
  });

  it.each(actions)("%s() is rejected without doing anything", async (_name, action) => {
    await expect(action()).rejects.toMatchObject(toLogin);
    expect(queries).toEqual([]);
    expect(signOut).not.toHaveBeenCalled();
  });

  it("found the pages and actions it is meant to sweep", () => {
    expect(pages).toEqual(
      expect.arrayContaining([
        "app/(hub)/page.tsx",
        "app/(hub)/layout.tsx",
        "app/(hub)/settings/page.tsx",
        "app/student/page.tsx",
        "app/student/layout.tsx",
        "app/student/settings/page.tsx",
        "app/student/courses/[courseId]/page.tsx",
        "app/fitness/layout.tsx",
        "app/fitness/page.tsx",
        "app/fitness/log/page.tsx",
        "app/fitness/log/[logId]/page.tsx",
        "app/fitness/progress/page.tsx",
        "app/fitness/workouts/page.tsx",
        "app/fitness/exercises/page.tsx",
        "app/fitness/settings/page.tsx",
      ]),
    );
    expect(pages).not.toContain("app/layout.tsx");
    expect(actions.map(([name]) => name)).toEqual(
      expect.arrayContaining(["createAssignment", "saveProfile", "logout"]),
    );
  });
});
