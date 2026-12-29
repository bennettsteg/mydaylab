import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { getLogDay, getLogMonth } from "./store";

// Live-database tests (needs a reachable DATABASE_URL): dedicated users are created in setup and
// deleted in teardown, which cascades to everything the tests create.

const USER_ID = `fitness-calendar-test-${process.pid}-${Date.now()}`;
const OTHER_USER_ID = `fitness-calendar-other-${process.pid}-${Date.now()}`;

const day = (value: string) => new Date(`${value}T00:00:00Z`);

async function exercise(userId: string, name: string, unit: "KG" | "LB" = "KG") {
  return (await prisma.fitnessExercise.create({ data: { userId, name, unit } })).id;
}

/** A Log on a stored day; each [exerciseId, weight, reps] is a ticked Set, in order. */
async function log(
  userId: string,
  date: string,
  sets: [string, number, number][],
  extra: { workoutName?: string; createdAt?: Date; exercises?: string[] } = {},
) {
  const exerciseIds = extra.exercises ?? [...new Set(sets.map(([id]) => id))];
  const created = await prisma.fitnessWorkoutLog.create({
    data: {
      userId,
      localDate: day(date),
      workoutName: extra.workoutName ?? null,
      createdAt: extra.createdAt,
      exercises: { create: exerciseIds.map((exerciseId, position) => ({ exerciseId, position })) },
      sets: {
        create: sets.map(([exerciseId, weight, reps], position) => ({
          exerciseId,
          weight,
          reps,
          position,
        })),
      },
    },
  });
  return created.id;
}

beforeAll(async () => {
  await prisma.user.createMany({ data: [{ id: USER_ID }, { id: OTHER_USER_ID }] });
});

beforeEach(async () => {
  await prisma.fitnessWorkoutLog.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.fitnessExercise.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.user.update({ where: { id: USER_ID }, data: { timezone: "America/Chicago" } });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.$disconnect();
});

describe("getLogMonth", () => {
  it("marks the days of the month that have a Log with Sets, counting two Logs on one day", async () => {
    const squat = await exercise(USER_ID, "Squat");
    await log(USER_ID, "2026-12-03", [[squat, 100, 5]]);
    await log(USER_ID, "2026-12-20", [[squat, 105, 5]]);
    await log(USER_ID, "2026-12-20", [[squat, 60, 10]]);

    expect(await getLogMonth(USER_ID, { year: 2026, month: 12 })).toEqual({
      year: 2026,
      month: 12,
      days: [
        { date: "2026-12-03", logCount: 1 },
        { date: "2026-12-20", logCount: 2 },
      ],
    });
  });

  it("includes the first and last day of the month and leaves the neighbours out", async () => {
    const squat = await exercise(USER_ID, "Squat");
    await log(USER_ID, "2026-11-30", [[squat, 90, 5]]);
    await log(USER_ID, "2026-12-01", [[squat, 95, 5]]);
    await log(USER_ID, "2026-12-31", [[squat, 100, 5]]);
    await log(USER_ID, "2027-01-01", [[squat, 105, 5]]);

    const december = await getLogMonth(USER_ID, { year: 2026, month: 12 });
    expect(december.days.map((d) => d.date)).toEqual(["2026-12-01", "2026-12-31"]);
    const january = await getLogMonth(USER_ID, { year: 2027, month: 1 });
    expect(january.days.map((d) => d.date)).toEqual(["2027-01-01"]);
  });

  it("does not mark a day whose only Log has no ticked Sets", async () => {
    const squat = await exercise(USER_ID, "Squat");
    await log(USER_ID, "2026-12-05", [], { exercises: [squat] });
    expect((await getLogMonth(USER_ID, { year: 2026, month: 12 })).days).toEqual([]);
  });

  it("is empty for a month with nothing and for a month that isn't one", async () => {
    expect((await getLogMonth(USER_ID, { year: 2026, month: 12 })).days).toEqual([]);
    expect((await getLogMonth(USER_ID, { year: 2026, month: 13 })).days).toEqual([]);
    expect((await getLogMonth(USER_ID, { year: Number.NaN, month: 1 })).days).toEqual([]);
  });

  it("keeps a Log on its stored day when the timezone setting changes", async () => {
    const squat = await exercise(USER_ID, "Squat");
    // 23:30 Chicago on 31 Dec is already 1 Jan in UTC and in Tokyo; the Log is dated 31 Dec.
    await log(USER_ID, "2026-12-31", [[squat, 100, 5]], {
      createdAt: new Date("2027-01-01T05:30:00Z"),
    });
    const before = await getLogMonth(USER_ID, { year: 2026, month: 12 });
    const beforeDay = await getLogDay(USER_ID, "2026-12-31");

    for (const timezone of ["Asia/Tokyo", "Pacific/Honolulu", "UTC"]) {
      await prisma.user.update({ where: { id: USER_ID }, data: { timezone } });
      expect(await getLogMonth(USER_ID, { year: 2026, month: 12 })).toEqual(before);
      expect((await getLogMonth(USER_ID, { year: 2027, month: 1 })).days).toEqual([]);
      expect(await getLogDay(USER_ID, "2026-12-31")).toEqual(beforeDay);
      expect(await getLogDay(USER_ID, "2027-01-01")).toEqual([]);
    }
    expect(before.days).toEqual([{ date: "2026-12-31", logCount: 1 }]);
  });

  it("counts only the account's own Logs", async () => {
    const mine = await exercise(USER_ID, "Squat");
    const theirs = await exercise(OTHER_USER_ID, "Squat");
    await log(USER_ID, "2026-12-10", [[mine, 100, 5]]);
    await log(OTHER_USER_ID, "2026-12-11", [[theirs, 100, 5]]);
    await log(OTHER_USER_ID, "2026-12-10", [[theirs, 100, 5]]);

    expect((await getLogMonth(USER_ID, { year: 2026, month: 12 })).days).toEqual([
      { date: "2026-12-10", logCount: 1 },
    ]);
  });
});

describe("getLogDay", () => {
  it("shows each Log of the day with its Workout, Exercises, Sets, weights and reps, earliest first", async () => {
    const bench = await exercise(USER_ID, "Bench Press");
    const curl = await exercise(USER_ID, "Curl", "LB");
    const evening = await log(USER_ID, "2026-12-20", [[curl, 30, 12]], {
      createdAt: new Date("2026-12-20T23:00:00Z"),
    });
    const morning = await log(
      USER_ID,
      "2026-12-20",
      [
        [bench, 60, 8],
        [bench, 62.5, 6],
        [curl, 25, 10],
      ],
      { workoutName: "Push day", createdAt: new Date("2026-12-20T14:00:00Z") },
    );
    await log(USER_ID, "2026-12-21", [[bench, 70, 3]]);

    const logs = await getLogDay(USER_ID, "2026-12-20");
    expect(logs.map((l) => l.id)).toEqual([morning, evening]);
    expect(logs[0]).toMatchObject({ date: "2026-12-20", workoutName: "Push day" });
    expect(logs[0].exercises.map((e) => [e.name, e.unit])).toEqual([
      ["Bench Press", "KG"],
      ["Curl", "LB"],
    ]);
    expect(logs[0].exercises[0].sets.map((s) => [s.weight, s.reps])).toEqual([
      [60, 8],
      [62.5, 6],
    ]);
    expect(logs[0].exercises[1].sets.map((s) => [s.weight, s.reps])).toEqual([[25, 10]]);
    expect(logs[1].workoutName).toBeNull();
    expect(logs[1].exercises[0].sets.map((s) => [s.weight, s.reps])).toEqual([[30, 12]]);
  });

  it("leaves out Logs without Sets, and Exercises of a Log that have no Sets", async () => {
    const bench = await exercise(USER_ID, "Bench Press");
    const row = await exercise(USER_ID, "Row");
    await log(USER_ID, "2026-12-20", [], { exercises: [bench] });
    const used = await log(USER_ID, "2026-12-20", [[bench, 60, 8]], { exercises: [row, bench] });

    const logs = await getLogDay(USER_ID, "2026-12-20");
    expect(logs.map((l) => l.id)).toEqual([used]);
    expect(logs[0].exercises.map((e) => e.name)).toEqual(["Bench Press"]);
  });

  it("is empty for a quiet day and for something that isn't a day", async () => {
    expect(await getLogDay(USER_ID, "2026-12-20")).toEqual([]);
    for (const crafted of ["", "2026-13-01", "2026-12-20' OR 1=1", undefined, { not: "" }]) {
      expect(await getLogDay(USER_ID, crafted as never)).toEqual([]);
    }
  });

  it("shows another account's Logs to no one", async () => {
    const theirs = await exercise(OTHER_USER_ID, "Squat");
    await log(OTHER_USER_ID, "2026-12-20", [[theirs, 100, 5]]);
    expect(await getLogDay(USER_ID, "2026-12-20")).toEqual([]);
  });
});
