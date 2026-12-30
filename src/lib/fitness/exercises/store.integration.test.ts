import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/db";
import { asId, type Id } from "@/lib/ids";

import {
  archiveExercise,
  createExercise,
  deleteExercise,
  EXERCISE_NOT_FOUND,
  listExercises,
  unarchiveExercise,
  updateExercise,
} from "./store";

const withSets = vi.hoisted(() => new Set<string>());
vi.mock("./usage", () => ({
  exerciseIdsWithSets: async (_userId: string, ids: string[]) =>
    new Set(ids.filter((id) => withSets.has(id))),
}));

const USER_ID = `fitness-exercise-test-${process.pid}-${Date.now()}`;
const OTHER_USER_ID = `fitness-exercise-other-${process.pid}-${Date.now()}`;

const idOf = async (userId: string, name: string) =>
  asId((await prisma.fitnessExercise.findFirstOrThrow({ where: { userId, name } })).id);

async function logASet(userId: string, exerciseId: Id) {
  const log = await prisma.fitnessWorkoutLog.create({
    data: { userId, localDate: new Date("2026-12-10T00:00:00Z") },
  });
  await prisma.fitnessLogExercise.create({
    data: { userId, logId: log.id, exerciseId, position: 0 },
  });
  await prisma.fitnessSet.create({
    data: { userId, logId: log.id, exerciseId, position: 0, weight: 50, reps: 10 },
  });
}

beforeAll(async () => {
  await prisma.user.createMany({ data: [{ id: USER_ID }, { id: OTHER_USER_ID }] });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.$disconnect();
});

beforeEach(async () => {
  withSets.clear();
  await prisma.fitnessWorkoutLog.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.fitnessExercise.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
});

describe("createExercise", () => {
  it("saves a validated Exercise for the user, in kg unless told otherwise", async () => {
    expect(await createExercise(USER_ID, { name: "  Chest Press  ", note: "Chest" })).toEqual({
      ok: true,
    });

    const saved = await prisma.fitnessExercise.findFirstOrThrow({ where: { userId: USER_ID } });
    expect(saved).toMatchObject({
      name: "Chest Press",
      note: "Chest",
      unit: "KG",
      archivedAt: null,
    });
  });

  it("can create the same movement twice, one per unit, for machines that differ", async () => {
    await createExercise(USER_ID, { name: "Leg Press", unit: "KG" });
    await createExercise(USER_ID, { name: "Leg Press", unit: "LB" });

    const { active } = await listExercises(USER_ID);
    expect(active.map((e) => [e.name, e.unit])).toEqual([
      ["Leg Press", "KG"],
      ["Leg Press", "LB"],
    ]);
  });

  it("refuses invalid input with the validation error and saves nothing", async () => {
    expect(await createExercise(USER_ID, { name: "   " })).toEqual({
      ok: false,
      error: "Enter an exercise name.",
    });
    expect(await createExercise(USER_ID, { name: "Row", unit: "stone" as never })).toEqual({
      ok: false,
      error: "Choose kg or lb.",
    });
    expect(await prisma.fitnessExercise.count({ where: { userId: USER_ID } })).toBe(0);
  });
});

describe("listExercises", () => {
  it("lists active Exercises by name and keeps archived ones separate", async () => {
    await createExercise(USER_ID, { name: "squat" });
    await createExercise(USER_ID, { name: "Bench Press" });
    await createExercise(USER_ID, { name: "Old Machine" });
    await archiveExercise(USER_ID, await idOf(USER_ID, "Old Machine"));

    const { active, archived } = await listExercises(USER_ID);
    expect(active.map((e) => e.name)).toEqual(["Bench Press", "squat"]);
    expect(archived.map((e) => e.name)).toEqual(["Old Machine"]);
  });

  it("says which Exercises have logged Sets", async () => {
    await createExercise(USER_ID, { name: "Bench Press" });
    await createExercise(USER_ID, { name: "Squat" });
    withSets.add(await idOf(USER_ID, "Bench Press"));

    const { active } = await listExercises(USER_ID);
    expect(active.map((e) => [e.name, e.hasSets])).toEqual([
      ["Bench Press", true],
      ["Squat", false],
    ]);
  });

  it("is empty for an account with no Exercises", async () => {
    expect(await listExercises(USER_ID)).toEqual({ active: [], archived: [] });
  });
});

describe("updateExercise", () => {
  it("renames and re-describes an Exercise", async () => {
    await createExercise(USER_ID, { name: "Chest Press" });
    const id = await idOf(USER_ID, "Chest Press");

    expect(await updateExercise(USER_ID, id, { name: "Machine Chest Press", note: "Chest" })).toEqual(
      { ok: true },
    );

    expect(await prisma.fitnessExercise.findUniqueOrThrow({ where: { id } })).toMatchObject({
      name: "Machine Chest Press",
      note: "Chest",
    });
  });

  it("refuses invalid input and changes nothing", async () => {
    await createExercise(USER_ID, { name: "Chest Press" });
    const id = await idOf(USER_ID, "Chest Press");

    expect(await updateExercise(USER_ID, id, { name: "" })).toEqual({
      ok: false,
      error: "Enter an exercise name.",
    });
    expect((await prisma.fitnessExercise.findUniqueOrThrow({ where: { id } })).name).toBe(
      "Chest Press",
    );
  });

  it("changes the unit while the Exercise has no Sets", async () => {
    await createExercise(USER_ID, { name: "Chest Press" });
    const id = await idOf(USER_ID, "Chest Press");

    expect(await updateExercise(USER_ID, id, { name: "Chest Press", unit: "LB" })).toEqual({
      ok: true,
    });
    expect((await prisma.fitnessExercise.findUniqueOrThrow({ where: { id } })).unit).toBe("LB");
  });

  describe("once the Exercise has Sets", () => {
    let id: Id;
    beforeEach(async () => {
      await createExercise(USER_ID, { name: "Chest Press", note: "Chest" });
      id = await idOf(USER_ID, "Chest Press");
      withSets.add(id);
    });

    it("refuses a unit change, says why, and changes nothing else either", async () => {
      const result = await updateExercise(USER_ID, id, {
        name: "Renamed",
        unit: "LB",
      });

      expect(result).toEqual({
        ok: false,
        error:
          "The unit is locked because this exercise has logged sets. Create a separate exercise to use the other unit.",
      });
      expect(await prisma.fitnessExercise.findUniqueOrThrow({ where: { id } })).toMatchObject({
        name: "Chest Press",
        unit: "KG",
      });
    });

    it("still renames when the unit is unchanged, and leaves the unit alone when it is left out", async () => {
      expect(await updateExercise(USER_ID, id, { name: "Renamed", unit: "KG" })).toEqual({
        ok: true,
      });
      expect(await updateExercise(USER_ID, id, { name: "Renamed again", note: null })).toEqual({
        ok: true,
      });

      expect(await prisma.fitnessExercise.findUniqueOrThrow({ where: { id } })).toMatchObject({
        name: "Renamed again",
        note: null,
        unit: "KG",
      });
    });
  });

  it("leaves the unit alone when the input leaves it out, rather than resetting it to kg", async () => {
    await createExercise(USER_ID, { name: "Leg Press", unit: "LB" });
    const id = await idOf(USER_ID, "Leg Press");

    expect(await updateExercise(USER_ID, id, { name: "Leg Press 45" })).toEqual({ ok: true });
    expect((await prisma.fitnessExercise.findUniqueOrThrow({ where: { id } })).unit).toBe("LB");
  });

  it("answers an unknown id as a missing Exercise", async () => {
    expect(await updateExercise(USER_ID, asId("no-such-id"), { name: "x" })).toEqual(EXERCISE_NOT_FOUND);
  });
});

describe("archiveExercise and unarchiveExercise", () => {
  it("archives an Exercise that has history, and unarchives it back into the active list", async () => {
    await createExercise(USER_ID, { name: "Chest Press" });
    const id = await idOf(USER_ID, "Chest Press");
    withSets.add(id);

    expect(await archiveExercise(USER_ID, id)).toEqual({ ok: true });
    let lists = await listExercises(USER_ID);
    expect(lists.active).toEqual([]);
    expect(lists.archived.map((e) => e.name)).toEqual(["Chest Press"]);

    expect(await unarchiveExercise(USER_ID, id)).toEqual({ ok: true });
    lists = await listExercises(USER_ID);
    expect(lists.active.map((e) => e.name)).toEqual(["Chest Press"]);
    expect(lists.archived).toEqual([]);
  });

  it("is harmless to repeat, and keeps the first archive time", async () => {
    await createExercise(USER_ID, { name: "Chest Press" });
    const id = await idOf(USER_ID, "Chest Press");

    await archiveExercise(USER_ID, id);
    const first = (await prisma.fitnessExercise.findUniqueOrThrow({ where: { id } })).archivedAt;
    expect(await archiveExercise(USER_ID, id)).toEqual({ ok: true });
    expect((await prisma.fitnessExercise.findUniqueOrThrow({ where: { id } })).archivedAt).toEqual(
      first,
    );
    expect(await unarchiveExercise(USER_ID, id)).toEqual({ ok: true });
    expect(await unarchiveExercise(USER_ID, id)).toEqual({ ok: true });
  });

  it("answers an unknown id as a missing Exercise", async () => {
    expect(await archiveExercise(USER_ID, asId("no-such-id"))).toEqual(EXERCISE_NOT_FOUND);
    expect(await unarchiveExercise(USER_ID, asId("no-such-id"))).toEqual(EXERCISE_NOT_FOUND);
  });
});

describe("deleteExercise", () => {
  it("deletes an Exercise that has never been logged", async () => {
    await createExercise(USER_ID, { name: "Mistake" });
    const id = await idOf(USER_ID, "Mistake");

    expect(await deleteExercise(USER_ID, id)).toEqual({ ok: true });
    expect(await prisma.fitnessExercise.count({ where: { userId: USER_ID } })).toBe(0);
  });

  it("is refused for an Exercise with Sets, with a message offering Archive", async () => {
    await createExercise(USER_ID, { name: "Chest Press" });
    const id = await idOf(USER_ID, "Chest Press");
    await logASet(USER_ID, id);

    expect(await deleteExercise(USER_ID, id)).toEqual({
      ok: false,
      error:
        "This exercise has logged sets, so it can't be deleted. Archive it instead to keep your history.",
      reason: "has-sets",
    });
    expect(await prisma.fitnessExercise.count({ where: { userId: USER_ID } })).toBe(1);
  });

  it("keeps the Exercise and its Set when the Set appears after any earlier check for Sets", async () => {
    await createExercise(USER_ID, { name: "Chest Press" });
    const id = await idOf(USER_ID, "Chest Press");
    await logASet(USER_ID, id);
    expect(withSets.has(id)).toBe(false);

    expect(await deleteExercise(USER_ID, id)).toMatchObject({ ok: false, reason: "has-sets" });
    expect(await prisma.fitnessSet.count({ where: { exerciseId: id } })).toBe(1);
  });

  it("answers an unknown id as a missing Exercise", async () => {
    expect(await deleteExercise(USER_ID, asId("no-such-id"))).toEqual(EXERCISE_NOT_FOUND);
  });
});
