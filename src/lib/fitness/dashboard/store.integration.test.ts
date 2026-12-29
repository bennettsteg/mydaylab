import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { getFitnessDashboard } from "./store";

// Live-database tests (needs a reachable DATABASE_URL): dedicated users are created in setup and
// deleted in teardown, which cascades to everything the tests create.

const USER_ID = `fitness-dashboard-test-${process.pid}-${Date.now()}`;
const OTHER_USER_ID = `fitness-dashboard-other-${process.pid}-${Date.now()}`;

// 10:00 on Tue 29 Dec 2026 in Chicago (UTC-6). The week is Mon 28 Dec to Sun 3 Jan.
const NOW = new Date("2026-12-29T16:00:00Z");

const exercise = async (userId: string, name: string, archived = false) =>
  (
    await prisma.fitnessExercise.create({
      data: { userId, name, archivedAt: archived ? new Date() : null },
    })
  ).id;

/** A Log on `date` with one ticked Set for each named Exercise (none when `exercises` is empty). */
async function log(
  userId: string,
  date: string,
  exercises: { id: string; sets: number }[] = [],
  extra: { workoutName?: string; createdAt?: Date } = {},
) {
  const created = await prisma.fitnessWorkoutLog.create({
    data: {
      userId,
      localDate: new Date(`${date}T00:00:00Z`),
      workoutName: extra.workoutName ?? null,
      createdAt: extra.createdAt,
      exercises: { create: exercises.map((e, position) => ({ exerciseId: e.id, position })) },
    },
  });
  for (const e of exercises) {
    for (let position = 0; position < e.sets; position++) {
      await prisma.fitnessSet.create({
        data: { logId: created.id, exerciseId: e.id, position, weight: 50, reps: 10 },
      });
    }
  }
  return created.id;
}

beforeAll(async () => {
  await prisma.user.createMany({ data: [{ id: USER_ID }, { id: OTHER_USER_ID }] });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.user.update({ where: { id: USER_ID }, data: { timezone: "America/Chicago" } });
  const owners = { userId: { in: [USER_ID, OTHER_USER_ID] } };
  await prisma.fitnessWorkoutLog.deleteMany({ where: owners });
  await prisma.fitnessWorkout.deleteMany({ where: owners });
  await prisma.fitnessExercise.deleteMany({ where: owners });
});

describe("getFitnessDashboard", () => {
  it("for a new Account: nothing last, nothing this week, and what's missing to start", async () => {
    expect(await getFitnessDashboard(USER_ID, NOW)).toEqual({
      today: "2026-12-29",
      timeZone: "America/Chicago",
      lastWorkout: null,
      weekCount: 0,
      hasExercises: false,
      hasWorkouts: false,
    });
  });

  it("reports whether there is an Exercise and a Workout to start from", async () => {
    const bench = await exercise(USER_ID, "Bench");
    expect(await getFitnessDashboard(USER_ID, NOW)).toMatchObject({
      hasExercises: true,
      hasWorkouts: false,
    });

    await prisma.fitnessWorkout.create({
      data: { userId: USER_ID, name: "Push", exercises: { create: { exerciseId: bench, position: 0 } } },
    });
    expect(await getFitnessDashboard(USER_ID, NOW)).toMatchObject({
      hasExercises: true,
      hasWorkouts: true,
    });
  });

  it("doesn't count archived Exercises as something to log", async () => {
    await exercise(USER_ID, "Retired", true);
    expect(await getFitnessDashboard(USER_ID, NOW)).toMatchObject({ hasExercises: false });
  });

  it("describes the most recent Log with Sets: how long ago, what it was, how many Sets", async () => {
    const squat = await exercise(USER_ID, "Squat");
    const press = await exercise(USER_ID, "Press");
    await log(USER_ID, "2026-12-20", [{ id: press, sets: 1 }]);
    const latest = await log(
      USER_ID,
      "2026-12-26",
      [
        { id: squat, sets: 3 },
        { id: press, sets: 0 },
      ],
      { workoutName: "Leg day" },
    );

    const { lastWorkout } = await getFitnessDashboard(USER_ID, NOW);
    expect(lastWorkout).toEqual({
      id: latest,
      date: "2026-12-26",
      daysAgo: 3,
      daysAgoLabel: "3 days ago",
      workoutName: "Leg day",
      exerciseNames: ["Squat"],
      setCount: 3,
    });
  });

  it("says Today for a Log dated today and Yesterday for the day before", async () => {
    const squat = await exercise(USER_ID, "Squat");
    await log(USER_ID, "2026-12-28", [{ id: squat, sets: 1 }]);
    expect((await getFitnessDashboard(USER_ID, NOW)).lastWorkout).toMatchObject({
      daysAgo: 1,
      daysAgoLabel: "Yesterday",
    });

    await log(USER_ID, "2026-12-29", [{ id: squat, sets: 1 }]);
    expect((await getFitnessDashboard(USER_ID, NOW)).lastWorkout).toMatchObject({
      daysAgo: 0,
      daysAgoLabel: "Today",
    });
  });

  it("prefers the later-created Log when two share the latest day", async () => {
    const squat = await exercise(USER_ID, "Squat");
    await log(USER_ID, "2026-12-27", [{ id: squat, sets: 1 }], {
      workoutName: "Morning",
      createdAt: new Date("2026-12-27T14:00:00Z"),
    });
    await log(USER_ID, "2026-12-27", [{ id: squat, sets: 1 }], {
      workoutName: "Evening",
      createdAt: new Date("2026-12-28T01:00:00Z"),
    });

    expect((await getFitnessDashboard(USER_ID, NOW)).lastWorkout).toMatchObject({
      workoutName: "Evening",
    });
  });

  it("ignores Logs with no Sets, in progress or abandoned", async () => {
    const squat = await exercise(USER_ID, "Squat");
    const real = await log(USER_ID, "2026-12-24", [{ id: squat, sets: 2 }]);
    await log(USER_ID, "2026-12-29", [{ id: squat, sets: 0 }]);
    await log(USER_ID, "2026-12-28");

    const dashboard = await getFitnessDashboard(USER_ID, NOW);
    expect(dashboard.lastWorkout).toMatchObject({ id: real, daysAgo: 5 });
    expect(dashboard.weekCount).toBe(0);
  });

  it("counts the Logs with Sets in the current Monday-to-Sunday week", async () => {
    const squat = await exercise(USER_ID, "Squat");
    const one = [{ id: squat, sets: 1 }];
    await log(USER_ID, "2026-12-27", one); // Sunday before: last week
    await log(USER_ID, "2026-12-28", one); // Monday
    await log(USER_ID, "2026-12-29", one); // Tuesday
    await log(USER_ID, "2026-12-29", one); // a second session the same day counts as its own
    await log(USER_ID, "2026-12-30", [{ id: squat, sets: 0 }]); // no Sets: not a workout

    expect((await getFitnessDashboard(USER_ID, NOW)).weekCount).toBe(3);
  });

  it("decides today and the week in the Account's timezone", async () => {
    const squat = await exercise(USER_ID, "Squat");
    await log(USER_ID, "2026-12-28", [{ id: squat, sets: 1 }]);
    // 03:00 UTC on Mon 28 Dec: Sunday evening in Chicago, Monday noon in Tokyo.
    const instant = new Date("2026-12-28T03:00:00Z");

    expect(await getFitnessDashboard(USER_ID, instant)).toMatchObject({
      today: "2026-12-27",
      weekCount: 0,
      lastWorkout: { daysAgo: -1, daysAgoLabel: "Today" },
    });

    await prisma.user.update({ where: { id: USER_ID }, data: { timezone: "Asia/Tokyo" } });
    expect(await getFitnessDashboard(USER_ID, instant)).toMatchObject({
      today: "2026-12-28",
      timeZone: "Asia/Tokyo",
      weekCount: 1,
      lastWorkout: { daysAgo: 0, daysAgoLabel: "Today" },
    });
  });

  it("leaves a Log on the day it was recorded when the timezone changes later", async () => {
    const squat = await exercise(USER_ID, "Squat");
    await log(USER_ID, "2026-12-26", [{ id: squat, sets: 1 }]);
    await prisma.user.update({ where: { id: USER_ID }, data: { timezone: "Pacific/Auckland" } });

    expect((await getFitnessDashboard(USER_ID, NOW)).lastWorkout).toMatchObject({
      date: "2026-12-26",
      daysAgo: 4,
    });
  });

  it("never reads another Account's Logs, Exercises or Workouts", async () => {
    const theirs = await exercise(OTHER_USER_ID, "Theirs");
    await log(OTHER_USER_ID, "2026-12-29", [{ id: theirs, sets: 2 }]);
    await prisma.fitnessWorkout.create({
      data: { userId: OTHER_USER_ID, name: "Theirs", exercises: { create: { exerciseId: theirs, position: 0 } } },
    });

    expect(await getFitnessDashboard(USER_ID, NOW)).toMatchObject({
      lastWorkout: null,
      weekCount: 0,
      hasExercises: false,
      hasWorkouts: false,
    });
  });
});
