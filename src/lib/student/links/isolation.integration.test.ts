import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import LinksPage from "@/app/student/links/page";
import { prisma } from "@/lib/db";
import { createLink, deleteLink } from "@/server-actions/student/link-actions";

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

const snapshotOf = (userId: string) =>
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

const FORGED_ACTION_ARGUMENTS = [undefined, null, {}, { not: "" }];

describe("a Link id that isn't a string", () => {
  beforeEach(async () => {
    await addLink(A, "Alpha Library");
    actAs(A);
  });

  it.each(FORGED_ACTION_ARGUMENTS)("%j matches none of the caller's own Links", async (forged) => {
    const before = await snapshotOf(A);

    expect(await deleteLink(forged as unknown as string)).toEqual(NOT_FOUND);

    expect(await snapshotOf(A)).toEqual(before);
  });
});

describe("another account's Link, by id", () => {
  it("can't be deleted, and answers as a nonexistent id does", async () => {
    const before = await snapshotOf(A);

    expect(await deleteLink(a)).toEqual(NOT_FOUND);
    expect(await deleteLink(`no-such-id-${RUN}`)).toEqual(NOT_FOUND);

    expect(await snapshotOf(A)).toEqual(before);
  });

  it("is still the owner's to delete", async () => {
    actAs(A);

    expect(await deleteLink(a)).toEqual({ ok: true });
    expect(await snapshotOf(A)).toEqual([]);
    expect(await snapshotOf(B)).toHaveLength(1);
  });
});

describe("another account's id inside the input", () => {
  it("ignores a userId and an id, so a Link can't be planted on or over another account's", async () => {
    const before = await snapshotOf(A);
    const smuggled = { name: "Planted", url: "planted.example.edu", userId: A, id: a };

    await createLink(smuggled);

    expect(await snapshotOf(A)).toEqual(before);
    expect(await prisma.link.count({ where: { userId: B, name: "Planted" } })).toBe(1);
  });
});

describe("what an account's pages show", () => {
  it("lists only its own Links on the Links page", async () => {
    const serialized = JSON.stringify(await LinksPage());

    expect(serialized).toContain("Bravo Portal");
    expect(serialized).toContain(b);
    expect(serialized).not.toContain("Alpha");
    expect(serialized).not.toContain("alpha");
    expect(serialized).not.toContain(a);
  });
});
