import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { deleteWorkout, updateWorkout } from "@/lib/fitness/workouts/store";
import { asId, type Id } from "@/lib/ids";

import {
  addExerciseToLog,
  deleteLog,
  deleteSet,
  getLog,
  getPreviousSets,
  LOG_NOT_FOUND,
  openLogPage,
  RECENT_LOG_LIMIT,
  removeExerciseFromLog,
  saveSet,
  startLog,
} from "./store";

const USER_ID = `fitness-log-test-${process.pid}-${Date.now()}`;
const OTHER_USER_ID = `fitness-log-other-${process.pid}-${Date.now()}`;

const TUESDAY_10AM_CHICAGO = new Date("2026-12-29T16:00:00Z");
const TODAY = "2026-12-29";

const exercise = async (userId: string, name: string, extra: { archived?: boolean } = {}) =>
  asId((
    await prisma.fitnessExercise.create({
      data: { userId, name, archivedAt: extra.archived ? new Date() : null },
    })
  ).id);

const start = async (input: { date?: string } = {}, now = TUESDAY_10AM_CHICAGO) => {
  const result = await startLog(USER_ID, input, now);
  if (!result.ok) throw new Error(result.error);
  return result.logId;
};

const setOf = (weight: string | number, reps: string | number, position = 0) => ({
  weight,
  reps,
  position,
});

const saved = async (logId: Id, exerciseId: Id, weight: number, reps: number, at = 0) => {
  const result = await saveSet(USER_ID, logId, exerciseId, setOf(weight, reps, at));
  if (!result.ok) throw new Error(result.error);
  return result.setId;
};

beforeAll(async () => {
  await prisma.user.createMany({ data: [{ id: USER_ID }, { id: OTHER_USER_ID }] });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.user.update({ where: { id: USER_ID }, data: { timezone: "America/Chicago" } });
  await prisma.fitnessWorkoutLog.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.fitnessWorkout.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.fitnessExercise.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
});

describe("startLog", () => {
  it("starts an empty freehand Log dated today in the Account's timezone", async () => {
    const logId = await start();

    expect(await getLog(USER_ID, logId)).toEqual({
      id: logId,
      date: TODAY,
      workoutName: null,
      exercises: [],
    });
  });

  it("dates the Log by the Account's timezone, not the server's", async () => {
    const mondayEveningChicagoTuesdayNoonTokyo = new Date("2026-12-29T03:00:00Z");
    const startedThen = () => start({}, mondayEveningChicagoTuesdayNoonTokyo);
    expect((await getLog(USER_ID, await startedThen()))?.date).toBe("2026-12-28");

    await prisma.user.update({ where: { id: USER_ID }, data: { timezone: "Asia/Tokyo" } });
    expect((await getLog(USER_ID, await startedThen()))?.date).toBe("2026-12-29");
  });

  it("can be backdated", async () => {
    const logId = await start({ date: "2026-12-01" });
    expect((await getLog(USER_ID, logId))?.date).toBe("2026-12-01");
  });

  it("allows several Logs on one day", async () => {
    const first = await start();
    const second = await start();
    expect(second).not.toBe(first);
    expect(await prisma.fitnessWorkoutLog.count({ where: { userId: USER_ID } })).toBe(2);
  });

  it("refuses a future day or a malformed date, and starts nothing", async () => {
    expect(await startLog(USER_ID, { date: "2026-12-30" }, TUESDAY_10AM_CHICAGO)).toEqual({
      ok: false,
      error: "Choose today or an earlier day.",
    });
    expect(await startLog(USER_ID, { date: "nope" }, TUESDAY_10AM_CHICAGO)).toEqual({
      ok: false,
      error: "Choose a valid date.",
    });
    expect(await prisma.fitnessWorkoutLog.count({ where: { userId: USER_ID } })).toBe(0);
  });
});

describe("a Log's Exercises", () => {
  it("keeps the Exercises added, in the order they were added, with their name and unit", async () => {
    const logId = await start();
    const press = await exercise(USER_ID, "Chest Press");
    const squat = await exercise(USER_ID, "Squat");
    await prisma.fitnessExercise.update({ where: { id: squat }, data: { unit: "LB" } });

    expect(await addExerciseToLog(USER_ID, logId, squat)).toMatchObject({ ok: true });
    expect(await addExerciseToLog(USER_ID, logId, press)).toMatchObject({ ok: true });

    expect((await getLog(USER_ID, logId))?.exercises).toEqual([
      { exerciseId: squat, name: "Squat", unit: "LB", archived: false, sets: [] },
      { exerciseId: press, name: "Chest Press", unit: "KG", archived: false, sets: [] },
    ]);
  });

  it("adding an Exercise already in the Log changes nothing", async () => {
    const logId = await start();
    const press = await exercise(USER_ID, "Chest Press");

    await addExerciseToLog(USER_ID, logId, press);
    expect(await addExerciseToLog(USER_ID, logId, press)).toMatchObject({ ok: true });

    expect((await getLog(USER_ID, logId))?.exercises).toHaveLength(1);
  });

  it("won't add an archived Exercise", async () => {
    const logId = await start();
    const old = await exercise(USER_ID, "Old Lift", { archived: true });

    expect(await addExerciseToLog(USER_ID, logId, old)).toEqual({
      ok: false,
      error: "That log or exercise no longer exists.",
    });
  });

  it("removing an Exercise takes its ticked Sets with it", async () => {
    const logId = await start();
    const press = await exercise(USER_ID, "Chest Press");
    await addExerciseToLog(USER_ID, logId, press);
    await saved(logId, press, 50, 10);

    expect(await removeExerciseFromLog(USER_ID, logId, press)).toEqual({ ok: true });

    expect((await getLog(USER_ID, logId))?.exercises).toEqual([]);
    expect(await prisma.fitnessSet.count({ where: { logId } })).toBe(0);
  });
});

describe("Sets: tick saves, untick removes", () => {
  it("saves a ticked Set with its decimal weight and reps, and restores it when the Log is reopened", async () => {
    const logId = await start();
    const press = await exercise(USER_ID, "Chest Press");
    await addExerciseToLog(USER_ID, logId, press);

    const result = await saveSet(USER_ID, logId, press, setOf("52,5", "8", 0));
    expect(result).toEqual({ ok: true, setId: expect.any(String) });
    await saved(logId, press, 55, 6, 1);

    const reopened = await getLog(USER_ID, logId);
    expect(reopened?.exercises[0].sets).toEqual([
      { id: (result as { setId: string }).setId, weight: 52.5, reps: 8 },
      { id: expect.any(String), weight: 55, reps: 6 },
    ]);
  });

  it("shows Sets in row order, whatever order they were ticked in", async () => {
    const logId = await start();
    const press = await exercise(USER_ID, "Chest Press");
    await addExerciseToLog(USER_ID, logId, press);
    await saved(logId, press, 60, 5, 2);
    await saved(logId, press, 50, 10, 0);
    await saved(logId, press, 55, 8, 1);

    const sets = (await getLog(USER_ID, logId))?.exercises[0].sets;
    expect(sets?.map((s) => s.weight)).toEqual([50, 55, 60]);
  });

  it("unticking deletes the Set", async () => {
    const logId = await start();
    const press = await exercise(USER_ID, "Chest Press");
    await addExerciseToLog(USER_ID, logId, press);
    const setId = await saved(logId, press, 50, 10);

    expect(await deleteSet(USER_ID, setId)).toEqual({ ok: true });

    expect((await getLog(USER_ID, logId))?.exercises[0].sets).toEqual([]);
    expect(await prisma.fitnessSet.count({ where: { logId } })).toBe(0);
  });

  it("rejects a bad weight or reps with a clear message and saves nothing", async () => {
    const logId = await start();
    const press = await exercise(USER_ID, "Chest Press");
    await addExerciseToLog(USER_ID, logId, press);

    expect(await saveSet(USER_ID, logId, press, setOf("heavy", 8))).toEqual({
      ok: false,
      error: "Enter the weight as a number, like 52.5.",
    });
    expect(await saveSet(USER_ID, logId, press, setOf(50, 8.5))).toEqual({
      ok: false,
      error: "Reps must be a whole number.",
    });
    expect(await prisma.fitnessSet.count({ where: { logId } })).toBe(0);
  });

  it("only takes a Set for an Exercise that is in the Log", async () => {
    const logId = await start();
    const press = await exercise(USER_ID, "Chest Press");

    expect(await saveSet(USER_ID, logId, press, setOf(50, 8))).toEqual({
      ok: false,
      error: "That log or exercise no longer exists.",
    });
  });

  it("can tick Sets on a past day's Log, including adding an Exercise to it later", async () => {
    const logId = await start({ date: "2026-11-02" });
    const press = await exercise(USER_ID, "Chest Press");
    await addExerciseToLog(USER_ID, logId, press);
    await saved(logId, press, 50, 10);

    expect((await getLog(USER_ID, logId))?.date).toBe("2026-11-02");
    expect((await getLog(USER_ID, logId))?.exercises[0].sets).toHaveLength(1);
  });
});

describe("deleteLog", () => {
  it("deletes the Log with its Exercises and Sets", async () => {
    const logId = await start();
    const press = await exercise(USER_ID, "Chest Press");
    await addExerciseToLog(USER_ID, logId, press);
    await saved(logId, press, 50, 10);

    expect(await deleteLog(USER_ID, logId)).toEqual({ ok: true });

    expect(await getLog(USER_ID, logId)).toBeNull();
    expect(await prisma.fitnessSet.count({ where: { logId } })).toBe(0);
    expect(await prisma.fitnessLogExercise.count({ where: { logId } })).toBe(0);
  });

  it("answers a Log that is gone as not found", async () => {
    expect(await deleteLog(USER_ID, asId("nope"))).toEqual(LOG_NOT_FOUND);
  });
});

describe("openLogPage", () => {
  it("lists Logs that have ticked Sets as history, newest day first, and leaves empty Logs out of it", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const squat = await exercise(USER_ID, "Squat");

    const older = await start({ date: "2026-12-20" });
    await addExerciseToLog(USER_ID, older, press);
    await saved(older, press, 50, 10);

    const newer = await start({ date: "2026-12-28" });
    await addExerciseToLog(USER_ID, newer, squat);
    await addExerciseToLog(USER_ID, newer, press);
    await saved(newer, squat, 100, 5);
    await saved(newer, press, 55, 8);
    await saved(newer, press, 55, 7, 1);

    const emptyBackdated = await start({ date: "2026-12-25" });

    const page = await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO);

    expect(page.today).toBe(TODAY);
    expect(page.recent).toEqual([
      {
        id: newer,
        date: "2026-12-28",
        workoutName: null,
        exerciseNames: ["Squat", "Chest Press"],
        setCount: 3,
      },
      {
        id: older,
        date: "2026-12-20",
        workoutName: null,
        exerciseNames: ["Chest Press"],
        setCount: 1,
      },
    ]);
    expect(page.recent.map((log) => log.id)).not.toContain(emptyBackdated);
  });

  it("offers Logs started today that have no Sets yet as in progress, to resume", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const logId = await start();
    await addExerciseToLog(USER_ID, logId, press);

    const page = await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO);

    expect(page.inProgress).toEqual([
      { id: logId, date: TODAY, workoutName: null, exerciseNames: ["Chest Press"], setCount: 0 },
    ]);
    expect(page.recent).toEqual([]);
    expect((await getLog(USER_ID, logId))?.exercises.map((e) => e.name)).toEqual(["Chest Press"]);
  });

  it("deletes empty Logs started before the current local day when the Log page is opened", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const yesterdayEmpty = await start({}, new Date("2026-12-28T16:00:00Z"));
    const yesterdayUsed = await start({}, new Date("2026-12-28T16:00:00Z"));
    await addExerciseToLog(USER_ID, yesterdayUsed, press);
    await saved(yesterdayUsed, press, 50, 10);
    const todayEmpty = await start();

    await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO);

    expect(await getLog(USER_ID, yesterdayEmpty)).toBeNull();
    expect(await getLog(USER_ID, yesterdayUsed)).not.toBeNull();
    expect(await getLog(USER_ID, todayEmpty)).not.toBeNull();
  });

  it("measures 'before today' in the Account's timezone", async () => {
    const mondayElevenThirtyPmChicago = new Date("2026-12-29T05:30:00Z");
    const tuesdayOneAmChicago = new Date("2026-12-29T07:00:00Z");
    const logId = await start({ date: "2026-12-28" }, mondayElevenThirtyPmChicago);

    await openLogPage(USER_ID, tuesdayOneAmChicago);
    expect(await getLog(USER_ID, logId)).toBeNull();
  });

  it("keeps a backdated empty Log started today", async () => {
    const logId = await start({ date: "2026-11-02" });
    await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO);
    expect(await getLog(USER_ID, logId)).not.toBeNull();
  });

  it("starting a Log also clears stale empty Logs", async () => {
    const stale = await start({}, new Date("2026-12-27T16:00:00Z"));
    await start();
    expect(await getLog(USER_ID, stale)).toBeNull();
  });
});

const workout = async (userId: string, name: string, exerciseIds: string[]) =>
  asId((
    await prisma.fitnessWorkout.create({
      data: {
        userId,
        name,
        exercises: { create: exerciseIds.map((exerciseId, position) => ({ exerciseId, position })) },
      },
    })
  ).id);

const startFrom = async (workoutId: string, input: { date?: string } = {}, now = TUESDAY_10AM_CHICAGO) => {
  const result = await startLog(USER_ID, { ...input, workoutId }, now);
  if (!result.ok) throw new Error(result.error);
  return result.logId;
};

describe("startLog from a Workout", () => {
  it("lists the Workout's Exercises in order, snapshots its name, and stores no Sets", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const squat = await exercise(USER_ID, "Squat");
    const push = await workout(USER_ID, "Push day", [squat, press]);

    const logId = await startFrom(push);

    const log = await getLog(USER_ID, logId);
    expect(log?.workoutName).toBe("Push day");
    expect(log?.exercises.map((e) => e.exerciseId)).toEqual([squat, press]);
    expect(log?.exercises.every((e) => e.sets.length === 0)).toBe(true);
    expect(await prisma.fitnessSet.count({ where: { logId } })).toBe(0);
    expect((await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO)).inProgress.map((l) => l.id)).toEqual([logId]);
  });

  it("can be backdated like a freehand Log", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const push = await workout(USER_ID, "Push day", [press]);
    expect((await getLog(USER_ID, await startFrom(push, { date: "2026-12-01" })))?.date).toBe(
      "2026-12-01",
    );
  });

  it("is unchanged by later edits to the Workout, including renaming and deleting it", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const squat = await exercise(USER_ID, "Squat");
    const push = await workout(USER_ID, "Push day", [press, squat]);
    const logId = await startFrom(push);
    await saved(logId, press, 50, 10);
    const before = await getLog(USER_ID, logId);

    await updateWorkout(USER_ID, push, { name: "Renamed", exerciseIds: [squat] });
    expect(await getLog(USER_ID, logId)).toEqual(before);

    expect(await deleteWorkout(USER_ID, push)).toEqual({ ok: true });
    expect(await getLog(USER_ID, logId)).toEqual(before);
    const row = await prisma.fitnessWorkoutLog.findUnique({ where: { id: logId } });
    expect(row?.workoutId).toBeNull();
    expect(row?.workoutName).toBe("Push day");
    expect((await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO)).recent[0].workoutName).toBe("Push day");
  });

  it("changing the Log for the day leaves the Workout alone", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const squat = await exercise(USER_ID, "Squat");
    const push = await workout(USER_ID, "Push day", [press]);
    const logId = await startFrom(push);

    await addExerciseToLog(USER_ID, logId, squat);
    await removeExerciseFromLog(USER_ID, logId, press);
    await saved(logId, squat, 100, 5);

    const row = await prisma.fitnessWorkout.findUnique({
      where: { id: push },
      include: { exercises: true },
    });
    expect(row?.name).toBe("Push day");
    expect(row?.exercises.map((e) => e.exerciseId)).toEqual([press]);
  });

  it("refuses a Workout that is gone or another account's, and starts nothing", async () => {
    const theirs = await workout(OTHER_USER_ID, "Their day", []);
    const gone = { ok: false, error: "That workout no longer exists." };

    expect(await startLog(USER_ID, { workoutId: theirs }, TUESDAY_10AM_CHICAGO)).toEqual(gone);
    expect(await startLog(USER_ID, { workoutId: "no-such-id" }, TUESDAY_10AM_CHICAGO)).toEqual(gone);
    for (const crafted of ["", {}, { not: "" }, 7]) {
      expect(await startLog(USER_ID, { workoutId: crafted }, TUESDAY_10AM_CHICAGO)).toEqual(gone);
    }
    expect(await prisma.fitnessWorkoutLog.count({ where: { userId: USER_ID } })).toBe(0);
  });

  it("starts an empty Workout as an empty Log", async () => {
    const empty = await workout(USER_ID, "Rest", []);
    expect((await getLog(USER_ID, await startFrom(empty)))?.exercises).toEqual([]);
  });
});

describe("getPreviousSets (prefill)", () => {
  const previous = async (logId: Id, ...exerciseIds: Id[]) => {
    const result = await getPreviousSets(USER_ID, logId, exerciseIds);
    if (!result) throw new Error("log not found");
    return result;
  };

  it("is returned by adding the Exercise to a Log, in row order", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const recent = await start({ date: "2026-12-20" });
    await addExerciseToLog(USER_ID, recent, press);
    await saved(recent, press, 52.5, 8, 1);
    await saved(recent, press, 50, 10, 0);

    const today = await start();
    expect(await addExerciseToLog(USER_ID, today, press)).toEqual({
      ok: true,
      previous: [
        { weight: 50, reps: 10 },
        { weight: 52.5, reps: 8 },
      ],
    });
  });

  it("is empty when adding an Exercise never logged before", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const logId = await start();
    expect(await addExerciseToLog(USER_ID, logId, press)).toEqual({ ok: true, previous: [] });
  });

  it("is nothing for an Exercise never logged before", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const logId = await start();
    await addExerciseToLog(USER_ID, logId, press);
    expect(await previous(logId, press)).toEqual({ [press]: [] });
  });

  it("is the Sets of the most recent Log that has Sets for it, in row order", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const older = await start({ date: "2026-12-10" });
    await addExerciseToLog(USER_ID, older, press);
    await saved(older, press, 40, 12);
    const recent = await start({ date: "2026-12-20" });
    await addExerciseToLog(USER_ID, recent, press);
    await saved(recent, press, 52.5, 8, 1);
    await saved(recent, press, 50, 10, 0);

    const today = await start();
    await addExerciseToLog(USER_ID, today, press);

    expect(await previous(today, press)).toEqual({
      [press]: [
        { weight: 50, reps: 10 },
        { weight: 52.5, reps: 8 },
      ],
    });
  });

  it("looks across Workouts and freehand sessions alike", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const push = await workout(USER_ID, "Push day", [press]);
    const other = await workout(USER_ID, "Other day", [press]);

    const fromPush = await startFrom(push, { date: "2026-12-10" });
    await saved(fromPush, press, 50, 10);
    const freehand = await start({ date: "2026-12-15" });
    await addExerciseToLog(USER_ID, freehand, press);
    await saved(freehand, press, 55, 8);

    const today = await startFrom(other);
    expect(await previous(today, press)).toEqual({ [press]: [{ weight: 55, reps: 8 }] });

    await deleteWorkout(USER_ID, push);
    await prisma.fitnessSet.deleteMany({ where: { logId: freehand } });
    expect(await previous(today, press)).toEqual({ [press]: [{ weight: 50, reps: 10 }] });
  });

  it("breaks a tie between Logs on the same day by creation time", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const morning = await start({ date: "2026-12-20" }, new Date("2026-12-20T14:00:00Z"));
    const evening = await start({ date: "2026-12-20" }, new Date("2026-12-20T23:00:00Z"));
    for (const [logId, weight] of [
      [morning, 50],
      [evening, 60],
    ] as const) {
      await addExerciseToLog(USER_ID, logId, press);
      await saved(logId, press, weight, 5);
    }

    const today = await start();
    await addExerciseToLog(USER_ID, today, press);
    expect(await previous(today, press)).toEqual({ [press]: [{ weight: 60, reps: 5 }] });
  });

  it("skips Logs with no Sets of that Exercise, and never uses unticked drafts", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const squat = await exercise(USER_ID, "Squat");
    const withSets = await start({ date: "2026-12-10" });
    await addExerciseToLog(USER_ID, withSets, press);
    await saved(withSets, press, 50, 10);

    const other = await start({ date: "2026-12-20" });
    await addExerciseToLog(USER_ID, other, squat);
    await saved(other, squat, 100, 5);
    const untouched = await start({ date: "2026-12-25" });
    await addExerciseToLog(USER_ID, untouched, press);

    const today = await start();
    await addExerciseToLog(USER_ID, today, press);
    await addExerciseToLog(USER_ID, today, squat);
    expect(await previous(today, press, squat)).toEqual({
      [press]: [{ weight: 50, reps: 10 }],
      [squat]: [{ weight: 100, reps: 5 }],
    });
  });

  it("leaves out the Log being opened, so today's ticked Sets aren't their own Previous", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const yesterday = await start({ date: "2026-12-28" });
    await addExerciseToLog(USER_ID, yesterday, press);
    await saved(yesterday, press, 50, 10);
    const today = await start();
    await addExerciseToLog(USER_ID, today, press);
    await saved(today, press, 60, 5);

    expect(await previous(today, press)).toEqual({ [press]: [{ weight: 50, reps: 10 }] });
    expect(await previous(yesterday, press)).toEqual({ [press]: [{ weight: 60, reps: 5 }] });
  });

  it("reads only the Account's own Logs, and answers null for a Log that isn't its own", async () => {
    const mine = await exercise(USER_ID, "Chest Press");
    const theirs = await exercise(OTHER_USER_ID, "Chest Press");
    const theirLog = await prisma.fitnessWorkoutLog.create({
      data: {
        userId: OTHER_USER_ID,
        localDate: new Date("2026-12-28T00:00:00Z"),
        exercises: { create: { exerciseId: theirs, position: 0 } },
      },
    });
    await prisma.fitnessSet.create({
      data: {
        userId: OTHER_USER_ID,
        logId: theirLog.id,
        exerciseId: theirs,
        position: 0,
        weight: 99,
        reps: 9,
      },
    });

    const today = await start();
    await addExerciseToLog(USER_ID, today, mine);
    expect(await previous(today, mine)).toEqual({ [mine]: [] });
    expect(await getPreviousSets(USER_ID, today, [theirs])).toBeNull();
    expect(await getPreviousSets(USER_ID, today, [mine, theirs])).toBeNull();
    expect(await getPreviousSets(USER_ID, asId(theirLog.id), [mine])).toBeNull();
    expect(await getPreviousSets(USER_ID, asId("no-such-log"), [mine])).toBeNull();
  });
});

describe("editing a past Log", () => {
  const pastLog = async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const logId = await start({ date: "2026-12-10" }, new Date("2026-12-10T16:00:00Z"));
    await addExerciseToLog(USER_ID, logId, press);
    const first = await saved(logId, press, 50, 10, 0);
    const second = await saved(logId, press, 52.5, 8, 1);
    return { logId, press, first, second };
  };

  it("changes a value in place: the Set keeps its row and the Log keeps its day", async () => {
    const { logId, press, first } = await pastLog();

    expect(await deleteSet(USER_ID, first)).toEqual({ ok: true });
    expect(await saveSet(USER_ID, logId, press, setOf("55", "9", 0))).toMatchObject({ ok: true });

    const log = await getLog(USER_ID, logId);
    expect(log?.date).toBe("2026-12-10");
    expect(log?.exercises[0].sets.map(({ weight, reps }) => ({ weight, reps }))).toEqual([
      { weight: 55, reps: 9 },
      { weight: 52.5, reps: 8 },
    ]);
  });

  it("unticks a Set and ticks it again", async () => {
    const { logId, press, second } = await pastLog();

    await deleteSet(USER_ID, second);
    expect((await getLog(USER_ID, logId))?.exercises[0].sets).toHaveLength(1);
    await saved(logId, press, 52.5, 8, 1);

    expect((await getLog(USER_ID, logId))?.exercises[0].sets).toHaveLength(2);
  });

  it("adds an Exercise and ticks Sets of it, and the history list shows both", async () => {
    const { logId } = await pastLog();
    const squat = await exercise(USER_ID, "Squat");

    expect(await addExerciseToLog(USER_ID, logId, squat)).toMatchObject({ ok: true });
    await saved(logId, squat, 100, 5);

    const page = await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO);
    expect(page.recent).toEqual([
      {
        id: logId,
        date: "2026-12-10",
        workoutName: null,
        exerciseNames: ["Chest Press", "Squat"],
        setCount: 3,
      },
    ]);
  });

  it("leaves out an Exercise added to the Log that has no ticked Set yet", async () => {
    const { logId } = await pastLog();
    const squat = await exercise(USER_ID, "Squat");
    await addExerciseToLog(USER_ID, logId, squat);

    expect((await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO)).recent[0].exerciseNames).toEqual(["Chest Press"]);
  });

  it("drops out of the history the moment its last Set is unticked, and is then cleaned up", async () => {
    const { logId, first, second } = await pastLog();

    await deleteSet(USER_ID, first);
    await deleteSet(USER_ID, second);

    expect(await getLog(USER_ID, logId)).not.toBeNull();
    const page = await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO);
    expect(page.recent).toEqual([]);
    expect(page.inProgress).toEqual([]);
    expect(await getLog(USER_ID, logId)).toBeNull();
  });
});

describe("deleting a past Log", () => {
  it("removes it from the history list, keeping every other Log and the Exercise", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const keep = await start({ date: "2026-12-12" });
    const drop = await start({ date: "2026-12-11" });
    for (const logId of [keep, drop]) {
      await addExerciseToLog(USER_ID, logId, press);
      await saved(logId, press, 50, 10);
    }

    expect(await deleteLog(USER_ID, drop)).toEqual({ ok: true });

    expect((await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO)).recent.map((log) => log.id)).toEqual([keep]);
    expect(await prisma.fitnessExercise.count({ where: { id: press } })).toBe(1);
    expect(await deleteLog(USER_ID, drop)).toEqual(LOG_NOT_FOUND);
  });
});

describe("the recent-Logs list", () => {
  it("shows each Log's date, the Workout it came from (as named then) and its Exercises", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const logId = await start({ date: "2026-12-15" });
    await prisma.fitnessWorkoutLog.update({ where: { id: logId }, data: { workoutName: "Push day" } });
    await addExerciseToLog(USER_ID, logId, press);
    await saved(logId, press, 50, 10);

    expect((await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO)).recent).toEqual([
      {
        id: logId,
        date: "2026-12-15",
        workoutName: "Push day",
        exerciseNames: ["Chest Press"],
        setCount: 1,
      },
    ]);
  });

  it("orders Logs of one day by when they were started, newest first", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const morning = await start({}, new Date("2026-12-29T14:00:00Z"));
    const evening = await start({}, new Date("2026-12-29T15:00:00Z"));
    for (const logId of [morning, evening]) {
      await addExerciseToLog(USER_ID, logId, press);
      await saved(logId, press, 50, 10);
    }

    expect((await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO)).recent.map((log) => log.id)).toEqual([evening, morning]);
  });

  it("lists only the most recent Logs", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const logs = await Promise.all(
      Array.from({ length: RECENT_LOG_LIMIT + 2 }, (_, i) =>
        prisma.fitnessWorkoutLog.create({
          data: {
            userId: USER_ID,
            localDate: new Date(Date.UTC(2026, 10, 1 + i)),
            exercises: { create: { exerciseId: press, position: 0 } },
            sets: { create: { exerciseId: press, position: 0, weight: 50, reps: 5 } },
          },
        }),
      ),
    );

    const { recent } = await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO);
    expect(recent).toHaveLength(RECENT_LOG_LIMIT);
    expect(recent.map((log) => log.id)).not.toContain(logs[0].id);
    expect(recent.map((log) => log.id)).not.toContain(logs[1].id);
  });
});

describe("empty Logs", () => {
  it("never appear as history, whatever day or Exercises they have", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const withExercise = await start({ date: "2026-12-20" });
    await addExerciseToLog(USER_ID, withExercise, press);
    await start({ date: "2026-12-21" });

    expect((await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO)).recent).toEqual([]);
  });

  it("are cleaned up for the account that opens the page or starts a Log, and no one else", async () => {
    const stale = new Date("2026-12-20T16:00:00Z");
    const press = await exercise(OTHER_USER_ID, "Their Press");
    const theirEmpty = await prisma.fitnessWorkoutLog.create({
      data: { userId: OTHER_USER_ID, localDate: new Date("2026-12-20T00:00:00Z"), createdAt: stale },
    });
    const theirUsed = await prisma.fitnessWorkoutLog.create({
      data: {
        userId: OTHER_USER_ID,
        localDate: new Date("2026-12-20T00:00:00Z"),
        createdAt: stale,
        exercises: { create: { exerciseId: press, position: 0 } },
        sets: { create: { exerciseId: press, position: 0, weight: 50, reps: 5 } },
      },
    });
    const mine = await start({}, stale);

    await openLogPage(USER_ID, TUESDAY_10AM_CHICAGO);
    await start();

    expect(await getLog(USER_ID, mine)).toBeNull();
    expect(await prisma.fitnessWorkoutLog.findUnique({ where: { id: theirEmpty.id } })).not.toBeNull();
    expect(await prisma.fitnessWorkoutLog.findUnique({ where: { id: theirUsed.id } })).not.toBeNull();
  });
});
