import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import LinksPage from "@/app/(dashboard)/links/page";
import { prisma } from "@/lib/db";
import { createLink, deleteLink } from "@/server-actions/student/link-actions";

// Live-database tests that one account can't reach another's Links, through the server actions
// and the page themselves. Two accounts, A (the owner of what is attacked) and B. Only the
// session is stood in for: session.integration.test.ts proves who requireUserId() answers with.

const acting = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/session", () => ({ requireUserId: async () => acting.userId }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const RUN = `${process.pid}-${Date.now()}`;
const A = `link-isolation-a-${RUN}`;
const B = `link-isolation-b-${RUN}`;
const NOT_FOUND = { ok: false, error: "That link no longer exists." };

let a: string;
let b: string;

const actAs = (userId: string) => {
  acting.userId = userId;
};

const addLink = async (userId: string, name: string) => {
  const link = await prisma.link.create({
    data: { userId, name, url: `https://${name.toLowerCase().replaceAll(" ", "-")}.example.edu` },
  });
  return link.id;
};

/** Every Link of an account, for "nothing changed". */
const everything = (userId: string) =>
  prisma.link.findMany({ where: { userId }, orderBy: { id: "asc" } });

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.user.createMany({ data: [{ id: A }, { id: B }] });
  a = await addLink(A, "Alpha Portal");
  b = await addLink(B, "Bravo Portal");
  actAs(B);
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.$disconnect();
});

// Server action arguments are whatever the client sends, whatever their TypeScript types say.
const CRAFTED = [undefined, null, {}, { not: "" }];

describe("a Link id that isn't a string", () => {
  beforeEach(async () => {
    await addLink(A, "Alpha Library");
    actAs(A);
  });

  it.each(CRAFTED)("%j matches none of the caller's own Links", async (crafted) => {
    const before = await everything(A);

    expect(await deleteLink(crafted as unknown as string)).toEqual(NOT_FOUND);

    expect(await everything(A)).toEqual(before);
  });
});

describe("another account's Link, by id", () => {
  it("can't be deleted, and answers as a nonexistent id does", async () => {
    const before = await everything(A);

    expect(await deleteLink(a)).toEqual(NOT_FOUND);
    expect(await deleteLink(`no-such-id-${RUN}`)).toEqual(NOT_FOUND);

    expect(await everything(A)).toEqual(before);
  });

  it("is still the owner's to delete", async () => {
    actAs(A);

    expect(await deleteLink(a)).toEqual({ ok: true });
    expect(await everything(A)).toEqual([]);
    expect(await everything(B)).toHaveLength(1);
  });
});

describe("another account's id inside the input", () => {
  it("ignores a userId and an id, so a Link can't be planted on or over another account's", async () => {
    const before = await everything(A);
    const smuggled = { name: "Planted", url: "planted.example.edu", userId: A, id: a };

    await createLink(smuggled);

    expect(await everything(A)).toEqual(before);
    expect(await prisma.link.count({ where: { userId: B, name: "Planted" } })).toBe(1);
  });
});

// A page is an async function returning elements; everything it hands to the browser is in
// their props, so the serialised tree is what the account gets to see.
describe("what an account's pages show", () => {
  it("lists only its own Links on the Links page", async () => {
    const html = JSON.stringify(await LinksPage());

    expect(html).toContain("Bravo Portal");
    expect(html).toContain(b);
    expect(html).not.toContain("Alpha");
    expect(html).not.toContain("alpha");
    expect(html).not.toContain(a);
  });
});
