import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import FitnessExercisesPage from "@/app/fitness/exercises/page";
import { prisma } from "@/lib/db";
import { listExercises } from "@/lib/fitness/exercises/store";
import { exerciseIdsWithSets } from "@/lib/fitness/exercises/usage";
import {
  archiveExercise,
  createExercise,
  deleteExercise,
  unarchiveExercise,
  updateExercise,
} from "@/server-actions/fitness/exercise-actions";

// Live-database tests that one account can't reach another's Fitness Exercises, through the
// server actions and the page themselves. Two accounts, A (the owner of what is attacked) and B.
// Only the session is stood in for: session.integration.test.ts proves who requireUserId()
// answers with. This file is started by the Exercises ticket and grows with each Fitness area
// (Workouts, Workout Logs, Sets); the final pass over all of them is ticket #55.

const acting = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/session", () => ({ requireUserId: async () => acting.userId }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const RUN = `${process.pid}-${Date.now()}`;
const A = `fitness-isolation-a-${RUN}`;
const B = `fitness-isolation-b-${RUN}`;

const NOT_FOUND = { ok: false, error: "That exercise no longer exists." };

let a: string;
let b: string;

const actAs = (userId: string) => {
  acting.userId = userId;
};

const addExercise = async (userId: string, name: string, archived = false) => {
  const exercise = await prisma.fitnessExercise.create({
    data: { userId, name, archivedAt: archived ? new Date() : null },
  });
  return exercise.id;
};

/** Every Exercise of an account, for "nothing changed". */
const everything = (userId: string) =>
  prisma.fitnessExercise.findMany({ where: { userId }, orderBy: { id: "asc" } });

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.user.createMany({ data: [{ id: A }, { id: B }] });
  a = await addExercise(A, "Alpha Press");
  b = await addExercise(B, "Bravo Press");
  actAs(B);
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.$disconnect();
});

// Server action arguments are whatever the client sends, whatever their TypeScript types say.
const CRAFTED = [undefined, null, {}, { not: "" }, ""];

// Every action that names an Exercise by id.
const BY_ID = {
  updateExercise: (id: string) => updateExercise(id, { name: "Renamed", unit: "LB" }),
  archiveExercise,
  unarchiveExercise,
  deleteExercise,
};

describe("an Exercise id that isn't a string", () => {
  beforeEach(async () => {
    await addExercise(A, "Alpha Squat");
    await addExercise(A, "Alpha Old", true);
    actAs(A);
  });

  describe.each(Object.entries(BY_ID))("%s", (_name, act) => {
    it.each(CRAFTED)("%j matches none of the caller's own Exercises", async (crafted) => {
      const before = await everything(A);
      expect(await act(crafted as unknown as string)).toEqual(NOT_FOUND);
      expect(await everything(A)).toEqual(before);
    });
  });
});

describe("another account's Exercise, by id", () => {
  describe.each(Object.entries(BY_ID))("%s", (_name, act) => {
    it("changes nothing, and answers as a nonexistent id does", async () => {
      const before = await everything(A);
      const mine = await everything(B);

      expect(await act(a)).toEqual(NOT_FOUND);
      expect(await act(`no-such-id-${RUN}`)).toEqual(NOT_FOUND);

      expect(await everything(A)).toEqual(before);
      expect(await everything(B)).toEqual(mine);
    });
  });

  it("is still the owner's to change", async () => {
    actAs(A);
    expect(await updateExercise(a, { name: "Alpha Press 2" })).toEqual({ ok: true });
    expect(await archiveExercise(a)).toEqual({ ok: true });
    expect(await unarchiveExercise(a)).toEqual({ ok: true });
    expect(await deleteExercise(a)).toEqual({ ok: true });
    expect(await everything(A)).toEqual([]);
    expect(await everything(B)).toHaveLength(1);
  });
});

describe("another account's id inside the input", () => {
  it("ignores a userId and an id, so an Exercise can't be planted on or over another account's", async () => {
    const before = await everything(A);
    const smuggled = { name: "Planted", userId: A, id: a };
    await createExercise(smuggled as never);
    await updateExercise(b, { ...smuggled, name: "Planted too" } as never);

    expect(await everything(A)).toEqual(before);
    expect(await prisma.fitnessExercise.count({ where: { userId: B, name: "Planted" } })).toBe(1);
    expect(await prisma.fitnessExercise.count({ where: { userId: B, name: "Planted too" } })).toBe(
      1,
    );
  });
});

// A page is an async function returning elements; everything it hands to the browser is in
// their props, so the serialised tree is what the account gets to see.
describe("what an account's pages show", () => {
  it("lists only its own Exercises, active and archived, on the Exercises page", async () => {
    await addExercise(A, "Alpha Archived", true);
    await addExercise(B, "Bravo Archived", true);

    const html = JSON.stringify(await FitnessExercisesPage());
    expect(html).toContain("Bravo Press");
    expect(html).toContain("Bravo Archived");
    expect(html).toContain(b);
    expect(html).not.toContain("Alpha");
    expect(html).not.toContain("alpha");
    expect(html).not.toContain(a);
  });
});

describe("the Exercise reads themselves", () => {
  it("listExercises returns only the caller's own, whatever the other account has", async () => {
    await addExercise(A, "Alpha Archived", true);
    const lists = await listExercises(B);
    expect(lists.active.map((e) => e.id)).toEqual([b]);
    expect(lists.archived).toEqual([]);
    expect(JSON.stringify(lists)).not.toContain(a);
  });

  it("exerciseIdsWithSets never reports another account's Exercise, or a Set in another account's Log", async () => {
    const log = await prisma.fitnessWorkoutLog.create({
      data: { userId: A, localDate: new Date("2026-12-20T00:00:00Z") },
    });
    // A's Log holds a Set of A's Exercise, and (a row the database allows but no action writes)
    // one naming B's Exercise: neither may count as B's Sets, nor the first as B's to see.
    await prisma.fitnessSet.createMany({
      data: [
        { logId: log.id, exerciseId: a, position: 0, weight: 50, reps: 5 },
        { logId: log.id, exerciseId: b, position: 1, weight: 50, reps: 5 },
      ],
    });
    expect([...(await exerciseIdsWithSets(B, [a, b]))]).toEqual([]);
    expect([...(await exerciseIdsWithSets(A, [a, b]))].sort()).toEqual([a, b].sort());
  });
});
