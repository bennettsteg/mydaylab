import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { asLocalDate, type LocalDate, utcMidnightOf } from "@/lib/time";

import { logsInWeek } from "./dates";
import { getFitnessDashboard } from "./store";

const USER_ID = `fitness-dashboard-test-${process.pid}-${Date.now()}`;
const OTHER_USER_ID = `fitness-dashboard-other-${process.pid}-${Date.now()}`;

const TUESDAY_10AM_CHICAGO = new Date("2026-12-29T16:00:00Z");

const exercise = async (userId: string, name: string, archived = false) =>
  (
    await prisma.fitnessExercise.create({
      data: { userId, name, archivedAt: archived ? new Date() : null },
    })
  ).id;

async function log(
  userId: string,
  date: LocalDate,
  exercises: { id: string; sets: number }[] = [],
  extra: { workoutName?: string; createdAt?: Date } = {},
) {
  const created = await prisma.fitnessWorkoutLog.create({
    data: {
      userId,
      localDate: utcMidnightOf(date),
      workoutName: extra.workoutName ?? null,
      createdAt: extra.createdAt,
      exercises: { create: exercises.map((e, position) => ({ exerciseId: e.id, position })) },
    },
  });
  for (const e of exercises) {
    for (let position = 0; position < e.sets; position++) {
      await prisma.fitnessSet.create({
        data: { userId, logId: created.id, exerciseId: e.id, position, weight: 50, reps: 10 },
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
    const dashboard = await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO);
    expect(dashboard).toMatchObject({
      today: "2026-12-29",
      timeZone: "America/Chicago",
      lastWorkout: null,
      workouts: [],
      hasActiveExercises: false,
    });
    expect(dashboard.weekDays).toHaveLength(7);
    expect(logsInWeek(dashboard.weekDays)).toBe(0);
  });

  it("reports whether there is an Exercise and a Workout to start from", async () => {
    const bench = await exercise(USER_ID, "Bench");
    expect(await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO)).toMatchObject({
      hasActiveExercises: true,
      workouts: [],
    });

    await prisma.fitnessWorkout.create({
      data: { userId: USER_ID, name: "Push", exercises: { create: { exerciseId: bench, position: 0 } } },
    });
    const dashboard = await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO);
    expect(dashboard.hasActiveExercises).toBe(true);
    expect(dashboard.workouts).toHaveLength(1);
  });

  it("lists the Workouts to start from, with what's in them and when each was last done", async () => {
    const bench = await exercise(USER_ID, "Bench");
    const row = await exercise(USER_ID, "Row");
    const curl = await exercise(USER_ID, "Curl");
    const make = async (name: string, ids: string[]) =>
      (
        await prisma.fitnessWorkout.create({
          data: {
            userId: USER_ID,
            name,
            exercises: { create: ids.map((exerciseId, position) => ({ exerciseId, position })) },
          },
        })
      ).id;
    const push = await make("Push", [bench, curl, row]);
    await make("Pull", [row]);
    await make("Empty", []);

    const logFrom = async (workoutId: string, date: LocalDate, sets: number) => {
      const id = await log(USER_ID, date, [{ id: bench, sets }]);
      await prisma.fitnessWorkoutLog.update({ where: { id }, data: { workoutId } });
    };
    await logFrom(push, asLocalDate("2026-12-20"), 2);
    await logFrom(push, asLocalDate("2026-12-26"), 1);
    await logFrom(push, asLocalDate("2026-12-28"), 0);

    const { workouts } = await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO);
    expect(workouts).toEqual([
      { id: expect.any(String), name: "Empty", summary: "No exercises yet", lastDoneLabel: null },
      { id: expect.any(String), name: "Pull", summary: "Row", lastDoneLabel: null },
      { id: push, name: "Push", summary: "Bench, Curl +1", lastDoneLabel: "3 days ago" },
    ]);
  });

  it("marks the days of this week that have a Log with Sets", async () => {
    const squat = await exercise(USER_ID, "Squat");
    await log(USER_ID, asLocalDate("2026-12-28"), [{ id: squat, sets: 1 }]);
    await log(USER_ID, asLocalDate("2026-12-29"), [{ id: squat, sets: 1 }]);
    await log(USER_ID, asLocalDate("2026-12-29"), [{ id: squat, sets: 2 }]);
    await log(USER_ID, asLocalDate("2026-12-30"), [{ id: squat, sets: 0 }]);
    await log(USER_ID, asLocalDate("2026-12-27"), [{ id: squat, sets: 1 }]);

    const { weekDays } = await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO);
    expect(weekDays.map((day) => day.logCount)).toEqual([1, 2, 0, 0, 0, 0, 0]);
    expect(weekDays.find((day) => day.isToday)?.date).toBe("2026-12-29");
  });

  it("doesn't count archived Exercises as something to log", async () => {
    await exercise(USER_ID, "Retired", true);
    expect(await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO)).toMatchObject({ hasActiveExercises: false });
  });

  it("describes the most recent Log with Sets: how long ago, what it was, how many Sets", async () => {
    const squat = await exercise(USER_ID, "Squat");
    const press = await exercise(USER_ID, "Press");
    await log(USER_ID, asLocalDate("2026-12-20"), [{ id: press, sets: 1 }]);
    const latest = await log(
      USER_ID,
      asLocalDate("2026-12-26"),
      [
        { id: squat, sets: 3 },
        { id: press, sets: 0 },
      ],
      { workoutName: "Leg day" },
    );

    const { lastWorkout } = await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO);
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
    await log(USER_ID, asLocalDate("2026-12-28"), [{ id: squat, sets: 1 }]);
    expect((await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO)).lastWorkout).toMatchObject({
      daysAgo: 1,
      daysAgoLabel: "Yesterday",
    });

    await log(USER_ID, asLocalDate("2026-12-29"), [{ id: squat, sets: 1 }]);
    expect((await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO)).lastWorkout).toMatchObject({
      daysAgo: 0,
      daysAgoLabel: "Today",
    });
  });

  it("prefers the later-created Log when two share the latest day", async () => {
    const squat = await exercise(USER_ID, "Squat");
    await log(USER_ID, asLocalDate("2026-12-27"), [{ id: squat, sets: 1 }], {
      workoutName: "Morning",
      createdAt: new Date("2026-12-27T14:00:00Z"),
    });
    await log(USER_ID, asLocalDate("2026-12-27"), [{ id: squat, sets: 1 }], {
      workoutName: "Evening",
      createdAt: new Date("2026-12-28T01:00:00Z"),
    });

    expect((await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO)).lastWorkout).toMatchObject({
      workoutName: "Evening",
    });
  });

  it("ignores Logs with no Sets, in progress or abandoned", async () => {
    const squat = await exercise(USER_ID, "Squat");
    const real = await log(USER_ID, asLocalDate("2026-12-24"), [{ id: squat, sets: 2 }]);
    await log(USER_ID, asLocalDate("2026-12-29"), [{ id: squat, sets: 0 }]);
    await log(USER_ID, asLocalDate("2026-12-28"));

    const dashboard = await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO);
    expect(dashboard.lastWorkout).toMatchObject({ id: real, daysAgo: 5 });
    expect(logsInWeek(dashboard.weekDays)).toBe(0);
  });

  it("counts the Logs with Sets in the current Monday-to-Sunday week", async () => {
    const squat = await exercise(USER_ID, "Squat");
    const one = [{ id: squat, sets: 1 }];
    const sundayLastWeek = asLocalDate("2026-12-27");
    const monday = asLocalDate("2026-12-28");
    const tuesday = asLocalDate("2026-12-29");
    const wednesday = asLocalDate("2026-12-30");
    await log(USER_ID, sundayLastWeek, one);
    await log(USER_ID, monday, one);
    await log(USER_ID, tuesday, one);
    await log(USER_ID, tuesday, one);
    await log(USER_ID, wednesday, [{ id: squat, sets: 0 }]);

    const mondayAndTwiceOnTuesday = 3;
    const { weekDays } = await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO);
    expect(logsInWeek(weekDays)).toBe(mondayAndTwiceOnTuesday);
  });

  it("decides today and the week in the Account's timezone", async () => {
    const squat = await exercise(USER_ID, "Squat");
    await log(USER_ID, asLocalDate("2026-12-28"), [{ id: squat, sets: 1 }]);
    const sundayEveningChicagoMondayNoonTokyo = new Date("2026-12-28T03:00:00Z");

    const chicago = await getFitnessDashboard(USER_ID, sundayEveningChicagoMondayNoonTokyo);
    expect(chicago).toMatchObject({
      today: "2026-12-27",
      lastWorkout: { daysAgo: -1, daysAgoLabel: "Today" },
    });
    expect(logsInWeek(chicago.weekDays)).toBe(0);

    await prisma.user.update({ where: { id: USER_ID }, data: { timezone: "Asia/Tokyo" } });
    const tokyo = await getFitnessDashboard(USER_ID, sundayEveningChicagoMondayNoonTokyo);
    expect(tokyo).toMatchObject({
      today: "2026-12-28",
      timeZone: "Asia/Tokyo",
      lastWorkout: { daysAgo: 0, daysAgoLabel: "Today" },
    });
    expect(logsInWeek(tokyo.weekDays)).toBe(1);
  });

  it("leaves a Log on the day it was recorded when the timezone changes later", async () => {
    const squat = await exercise(USER_ID, "Squat");
    await log(USER_ID, asLocalDate("2026-12-26"), [{ id: squat, sets: 1 }]);
    await prisma.user.update({ where: { id: USER_ID }, data: { timezone: "Pacific/Auckland" } });

    expect((await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO)).lastWorkout).toMatchObject({
      date: "2026-12-26",
      daysAgo: 4,
    });
  });

  it("never reads another Account's Logs, Exercises or Workouts", async () => {
    const theirs = await exercise(OTHER_USER_ID, "Theirs");
    await log(OTHER_USER_ID, asLocalDate("2026-12-29"), [{ id: theirs, sets: 2 }]);
    await prisma.fitnessWorkout.create({
      data: { userId: OTHER_USER_ID, name: "Theirs", exercises: { create: { exerciseId: theirs, position: 0 } } },
    });

    const dashboard = await getFitnessDashboard(USER_ID, TUESDAY_10AM_CHICAGO);
    expect(dashboard).toMatchObject({ lastWorkout: null, workouts: [], hasActiveExercises: false });
    expect(logsInWeek(dashboard.weekDays)).toBe(0);
  });
});
