import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { exerciseIdsWithSets } from "@/lib/fitness/exercises/usage";
import {
  archiveExercise,
  createExercise,
  deleteExercise,
  listExercises,
  unarchiveExercise,
  updateExercise,
} from "@/lib/fitness/exercises/store";
import {
  EXERCISE_HAS_SETS_MESSAGE,
  EXERCISE_UNIT_LOCKED_MESSAGE,
} from "@/lib/fitness/exercises/validation";

import { addExerciseToLog, deleteLog, deleteSet, getLog, saveSet, startLog } from "./store";

// The Exercise rules that depend on Sets, proved end to end: nothing is stood in, so Sets are
// really ticked through the Log functions. (The Exercise store's own tests replace the Sets
// lookup, to test the rules in isolation.)

const USER_ID = `fitness-rules-test-${process.pid}-${Date.now()}`;
const OTHER_USER_ID = `fitness-rules-other-${process.pid}-${Date.now()}`;

const idOf = async (userId: string, name: string) =>
  (await prisma.fitnessExercise.findFirstOrThrow({ where: { userId, name } })).id;

/** Creates an Exercise and ticks one Set of it in a fresh Log. */
async function exerciseWithASet(name: string, userId = USER_ID) {
  await createExercise(userId, { name, unit: "KG" });
  const exerciseId = await idOf(userId, name);
  const log = await startLog(userId, {});
  if (!log.ok) throw new Error(log.error);
  await addExerciseToLog(userId, log.logId, exerciseId);
  const set = await saveSet(userId, log.logId, exerciseId, { weight: 50, reps: 10, position: 0 });
  if (!set.ok) throw new Error(set.error);
  return { exerciseId, logId: log.logId, setId: set.setId };
}

beforeAll(async () => {
  await prisma.user.createMany({ data: [{ id: USER_ID }, { id: OTHER_USER_ID }] });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.fitnessWorkoutLog.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.fitnessExercise.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
});

describe("exerciseIdsWithSets", () => {
  it("names the Exercises that have a ticked Set, and only those asked about", async () => {
    const used = await exerciseWithASet("Used");
    await createExercise(USER_ID, { name: "Unused" });
    const unused = await idOf(USER_ID, "Unused");

    expect(await exerciseIdsWithSets(USER_ID, [used.exerciseId, unused])).toEqual(
      new Set([used.exerciseId]),
    );
    expect(await exerciseIdsWithSets(USER_ID, [unused])).toEqual(new Set());
    expect(await exerciseIdsWithSets(USER_ID, [])).toEqual(new Set());
  });

  it("an Exercise in a Log with no ticked Set yet has no Sets", async () => {
    await createExercise(USER_ID, { name: "Pending" });
    const pending = await idOf(USER_ID, "Pending");
    const log = await startLog(USER_ID, {});
    if (!log.ok) throw new Error(log.error);
    await addExerciseToLog(USER_ID, log.logId, pending);

    expect(await exerciseIdsWithSets(USER_ID, [pending])).toEqual(new Set());
  });

  it("goes by the Log's owner, so another account's id is never reported", async () => {
    const theirs = await exerciseWithASet("Theirs", OTHER_USER_ID);

    expect(await exerciseIdsWithSets(USER_ID, [theirs.exerciseId])).toEqual(new Set());
    expect(await exerciseIdsWithSets(OTHER_USER_ID, [theirs.exerciseId])).toEqual(
      new Set([theirs.exerciseId]),
    );
  });

  it("stops reporting an Exercise once its Sets are unticked", async () => {
    const used = await exerciseWithASet("Used");
    await deleteSet(USER_ID, used.setId);

    expect(await exerciseIdsWithSets(USER_ID, [used.exerciseId])).toEqual(new Set());
  });
});

describe("the unit lock", () => {
  it("is open until the first Set is ticked, then refused with the reason", async () => {
    await createExercise(USER_ID, { name: "Squat", unit: "KG" });
    const squat = await idOf(USER_ID, "Squat");
    expect(await updateExercise(USER_ID, squat, { name: "Squat", unit: "LB" })).toEqual({ ok: true });

    const log = await startLog(USER_ID, {});
    if (!log.ok) throw new Error(log.error);
    await addExerciseToLog(USER_ID, log.logId, squat);
    await saveSet(USER_ID, log.logId, squat, { weight: 100, reps: 5, position: 0 });

    expect(await updateExercise(USER_ID, squat, { name: "Squat", unit: "KG" })).toEqual({
      ok: false,
      error: EXERCISE_UNIT_LOCKED_MESSAGE,
    });
    expect((await prisma.fitnessExercise.findUniqueOrThrow({ where: { id: squat } })).unit).toBe("LB");
    expect((await listExercises(USER_ID)).active[0]).toMatchObject({ unit: "LB", hasSets: true });
  });

  it("still lets the name change", async () => {
    const { exerciseId } = await exerciseWithASet("Squat");
    expect(await updateExercise(USER_ID, exerciseId, { name: "Back Squat", unit: "KG" })).toEqual({
      ok: true,
    });
    expect((await getLog(USER_ID, (await prisma.fitnessWorkoutLog.findFirstOrThrow({ where: { userId: USER_ID } })).id))?.exercises[0].name).toBe("Back Squat");
  });

  it("opens again when the last Set is unticked", async () => {
    const { exerciseId, setId } = await exerciseWithASet("Squat");
    await deleteSet(USER_ID, setId);

    expect(await updateExercise(USER_ID, exerciseId, { name: "Squat", unit: "LB" })).toEqual({
      ok: true,
    });
  });
});

describe("deleting an Exercise", () => {
  it("is refused once it has Sets, offering Archive, and removes nothing", async () => {
    const { exerciseId, logId } = await exerciseWithASet("Squat");

    expect(await deleteExercise(USER_ID, exerciseId)).toEqual({
      ok: false,
      error: EXERCISE_HAS_SETS_MESSAGE,
    });
    expect(EXERCISE_HAS_SETS_MESSAGE).toMatch(/archive/i);
    expect(await prisma.fitnessExercise.count({ where: { id: exerciseId } })).toBe(1);
    expect((await getLog(USER_ID, logId))?.exercises[0].sets).toHaveLength(1);
  });

  it("works for an Exercise that is only listed in a Log, which then drops it", async () => {
    await createExercise(USER_ID, { name: "Pending" });
    const pending = await idOf(USER_ID, "Pending");
    const log = await startLog(USER_ID, {});
    if (!log.ok) throw new Error(log.error);
    await addExerciseToLog(USER_ID, log.logId, pending);

    expect(await deleteExercise(USER_ID, pending)).toEqual({ ok: true });
    expect((await getLog(USER_ID, log.logId))?.exercises).toEqual([]);
  });

  it("works again after the Log holding its Sets is deleted", async () => {
    const { exerciseId, logId } = await exerciseWithASet("Squat");
    await deleteLog(USER_ID, logId);

    expect(await deleteExercise(USER_ID, exerciseId)).toEqual({ ok: true });
  });
});

describe("archiving an Exercise that has history", () => {
  it("hides it from the pickers but keeps its Log, Sets and name", async () => {
    const { exerciseId, logId } = await exerciseWithASet("Squat");

    expect(await archiveExercise(USER_ID, exerciseId)).toEqual({ ok: true });

    const lists = await listExercises(USER_ID);
    expect(lists.active).toEqual([]);
    expect(lists.archived.map((e) => e.name)).toEqual(["Squat"]);
    expect(await getLog(USER_ID, logId)).toMatchObject({
      exercises: [{ name: "Squat", archived: true, sets: [{ weight: 50, reps: 10 }] }],
    });
  });

  it("can't be added to a new Log while archived, and can again once unarchived", async () => {
    const { exerciseId } = await exerciseWithASet("Squat");
    await archiveExercise(USER_ID, exerciseId);
    const log = await startLog(USER_ID, {});
    if (!log.ok) throw new Error(log.error);

    expect(await addExerciseToLog(USER_ID, log.logId, exerciseId)).toMatchObject({ ok: false });

    await unarchiveExercise(USER_ID, exerciseId);
    expect(await addExerciseToLog(USER_ID, log.logId, exerciseId)).toEqual({ ok: true });
  });
});
