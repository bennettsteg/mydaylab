import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import {
  addExerciseToLog,
  deleteLog,
  deleteSet,
  getLog,
  LOG_NOT_FOUND,
  openLogPage,
  removeExerciseFromLog,
  saveSet,
  startLog,
} from "./store";

// Live-database tests (needs a reachable DATABASE_URL): dedicated users are created in setup and
// deleted in teardown, which cascades to everything the tests create.

const USER_ID = `fitness-log-test-${process.pid}-${Date.now()}`;
const OTHER_USER_ID = `fitness-log-other-${process.pid}-${Date.now()}`;

// 10:00 on Tue 29 Dec 2026 in Chicago (UTC-6).
const NOW = new Date("2026-12-29T16:00:00Z");
const TODAY = "2026-12-29";

const exercise = async (userId: string, name: string, extra: { archived?: boolean } = {}) =>
  (
    await prisma.fitnessExercise.create({
      data: { userId, name, archivedAt: extra.archived ? new Date() : null },
    })
  ).id;

const start = async (input: { date?: string } = {}, now = NOW) => {
  const result = await startLog(USER_ID, input, now);
  if (!result.ok) throw new Error(result.error);
  return result.logId;
};

const setOf = (weight: string | number, reps: string | number, position = 0) => ({
  weight,
  reps,
  position,
});

const saved = async (logId: string, exerciseId: string, weight: number, reps: number, at = 0) => {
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
    // 03:00 UTC on the 29th is still the evening of the 28th in Chicago, already the 29th in Tokyo.
    const late = new Date("2026-12-29T03:00:00Z");
    expect((await getLog(USER_ID, await start({}, late)))?.date).toBe("2026-12-28");

    await prisma.user.update({ where: { id: USER_ID }, data: { timezone: "Asia/Tokyo" } });
    expect((await getLog(USER_ID, await start({}, late)))?.date).toBe("2026-12-29");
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
    expect(await startLog(USER_ID, { date: "2026-12-30" }, NOW)).toEqual({
      ok: false,
      error: "Choose today or an earlier day.",
    });
    expect(await startLog(USER_ID, { date: "nope" }, NOW)).toEqual({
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

    expect(await addExerciseToLog(USER_ID, logId, squat)).toEqual({ ok: true });
    expect(await addExerciseToLog(USER_ID, logId, press)).toEqual({ ok: true });

    expect((await getLog(USER_ID, logId))?.exercises).toEqual([
      { exerciseId: squat, name: "Squat", unit: "LB", archived: false, sets: [] },
      { exerciseId: press, name: "Chest Press", unit: "KG", archived: false, sets: [] },
    ]);
  });

  it("adding an Exercise already in the Log changes nothing", async () => {
    const logId = await start();
    const press = await exercise(USER_ID, "Chest Press");

    await addExerciseToLog(USER_ID, logId, press);
    expect(await addExerciseToLog(USER_ID, logId, press)).toEqual({ ok: true });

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
    expect(await deleteLog(USER_ID, "nope")).toEqual(LOG_NOT_FOUND);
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

    const page = await openLogPage(USER_ID, NOW);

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

    const page = await openLogPage(USER_ID, NOW);

    expect(page.inProgress).toEqual([
      { id: logId, date: TODAY, workoutName: null, exerciseNames: ["Chest Press"], setCount: 0 },
    ]);
    expect(page.recent).toEqual([]);
    // Resuming restores the Exercise list it had.
    expect((await getLog(USER_ID, logId))?.exercises.map((e) => e.name)).toEqual(["Chest Press"]);
  });

  it("deletes empty Logs started before the current local day when the Log page is opened", async () => {
    const press = await exercise(USER_ID, "Chest Press");
    const yesterdayEmpty = await start({}, new Date("2026-12-28T16:00:00Z"));
    const yesterdayUsed = await start({}, new Date("2026-12-28T16:00:00Z"));
    await addExerciseToLog(USER_ID, yesterdayUsed, press);
    await saved(yesterdayUsed, press, 50, 10);
    const todayEmpty = await start();

    await openLogPage(USER_ID, NOW);

    expect(await getLog(USER_ID, yesterdayEmpty)).toBeNull();
    expect(await getLog(USER_ID, yesterdayUsed)).not.toBeNull();
    expect(await getLog(USER_ID, todayEmpty)).not.toBeNull();
  });

  it("measures 'before today' in the Account's timezone", async () => {
    // Started at 23:30 Chicago on the 28th (05:30 UTC on the 29th), still before the 29th Chicago.
    const lateStart = new Date("2026-12-29T05:30:00Z");
    const logId = await start({ date: "2026-12-28" }, lateStart);

    // 01:00 Chicago on the 29th: a new local day, so the stale empty Log goes.
    await openLogPage(USER_ID, new Date("2026-12-29T07:00:00Z"));
    expect(await getLog(USER_ID, logId)).toBeNull();
  });

  it("keeps a backdated empty Log started today", async () => {
    const logId = await start({ date: "2026-11-02" });
    await openLogPage(USER_ID, NOW);
    expect(await getLog(USER_ID, logId)).not.toBeNull();
  });

  it("starting a Log also clears stale empty Logs", async () => {
    const stale = await start({}, new Date("2026-12-27T16:00:00Z"));
    await start();
    expect(await getLog(USER_ID, stale)).toBeNull();
  });
});
