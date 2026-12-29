import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { getProgression } from "./store";

// Live-database tests (needs a reachable DATABASE_URL): dedicated users are created in setup and
// deleted in teardown, which cascades to everything the tests create.

const RUN = `${process.pid}-${Date.now()}`;
const USER_ID = `fitness-progress-test-${RUN}`;
const OTHER_USER_ID = `fitness-progress-other-${RUN}`;

beforeAll(async () => {
  await prisma.user.createMany({ data: [{ id: USER_ID }, { id: OTHER_USER_ID }] });
});

beforeEach(async () => {
  await prisma.fitnessWorkoutLog.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.fitnessExercise.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.$disconnect();
});

const exercise = (userId: string, name: string, extra: { unit?: "KG" | "LB"; archived?: boolean } = {}) =>
  prisma.fitnessExercise
    .create({
      data: {
        userId,
        name,
        unit: extra.unit ?? "KG",
        archivedAt: extra.archived ? new Date() : null,
      },
    })
    .then((e) => e.id);

/** A Log on `date` holding ticked Sets of the Exercise, as [weight, reps]. */
async function log(
  userId: string,
  exerciseId: string,
  date: string,
  sets: [number, number][],
  createdAt = new Date(`${date}T12:00:00Z`),
) {
  const created = await prisma.fitnessWorkoutLog.create({
    data: {
      userId,
      localDate: new Date(`${date}T00:00:00Z`),
      createdAt,
      exercises: { create: { exerciseId, position: 0 } },
      sets: {
        create: sets.map(([weight, reps], position) => ({ exerciseId, position, weight, reps })),
      },
    },
  });
  return created.id;
}

describe("getProgression", () => {
  it("charts an Exercise logged at 50 then 55: start, current, change and best", async () => {
    const id = await exercise(USER_ID, "Bench Press");
    await log(USER_ID, id, "2026-12-01", [[50, 8]]);
    await log(USER_ID, id, "2026-12-08", [[55, 5]]);

    const result = await getProgression(USER_ID, id);
    expect(result).not.toBeNull();
    expect(result!.exercise).toEqual({ id, name: "Bench Press", unit: "KG", archived: false });
    expect(result!.points.map((p) => [p.date, p.weight, p.reps])).toEqual([
      ["2026-12-01", 50, 8],
      ["2026-12-08", 55, 5],
    ]);
    expect(result!.summary).toEqual({ start: 50, current: 55, change: 5, best: 55 });
  });

  it("takes each Log's heaviest Set, with decimals and its reps", async () => {
    const id = await exercise(USER_ID, "Row");
    await log(USER_ID, id, "2026-12-01", [
      [40, 12],
      [52.5, 6],
      [45, 10],
    ]);
    const result = await getProgression(USER_ID, id);
    expect(result!.points).toEqual([
      expect.objectContaining({ date: "2026-12-01", weight: 52.5, reps: 6 }),
    ]);
  });

  it("orders by Log date, then creation time, for Logs on one day and backdated ones", async () => {
    const id = await exercise(USER_ID, "Squat");
    await log(USER_ID, id, "2026-12-10", [[70, 5]]);
    await log(USER_ID, id, "2026-12-02", [[60, 5]], new Date("2026-12-12T10:00:00Z")); // backdated
    await log(USER_ID, id, "2026-12-10", [[75, 3]], new Date("2026-12-10T20:00:00Z")); // evening
    const result = await getProgression(USER_ID, id);
    expect(result!.points.map((p) => [p.date, p.weight])).toEqual([
      ["2026-12-02", 60],
      ["2026-12-10", 70],
      ["2026-12-10", 75],
    ]);
  });

  it("keeps an archived Exercise's history", async () => {
    const id = await exercise(USER_ID, "Retired lift", { archived: true });
    await log(USER_ID, id, "2026-12-01", [[30, 10]]);
    const result = await getProgression(USER_ID, id);
    expect(result!.exercise.archived).toBe(true);
    expect(result!.points).toHaveLength(1);
  });

  it("answers in the Exercise's own unit, with no conversion", async () => {
    const lb = await exercise(USER_ID, "Leg press (lb)", { unit: "LB" });
    const kg = await exercise(USER_ID, "Leg press (kg)", { unit: "KG" });
    await log(USER_ID, lb, "2026-12-01", [[225, 5]]);
    await log(USER_ID, kg, "2026-12-01", [[100, 5]]);

    const inLb = await getProgression(USER_ID, lb);
    expect(inLb!.exercise.unit).toBe("LB");
    expect(inLb!.summary).toEqual({ start: 225, current: 225, change: 0, best: 225 });
    expect((await getProgression(USER_ID, kg))!.summary!.best).toBe(100);
  });

  it("ignores Sets of other Exercises in the same Log", async () => {
    const bench = await exercise(USER_ID, "Bench");
    const fly = await exercise(USER_ID, "Fly");
    const logId = await log(USER_ID, bench, "2026-12-01", [[50, 8]]);
    await prisma.fitnessLogExercise.create({ data: { logId, exerciseId: fly, position: 1 } });
    await prisma.fitnessSet.create({
      data: { logId, exerciseId: fly, position: 0, weight: 200, reps: 1 },
    });
    expect((await getProgression(USER_ID, bench))!.summary!.best).toBe(50);
  });

  it("has no points for an Exercise never logged, and a Log without Sets is no point", async () => {
    const id = await exercise(USER_ID, "Curl");
    await prisma.fitnessWorkoutLog.create({
      data: {
        userId: USER_ID,
        localDate: new Date("2026-12-01T00:00:00Z"),
        exercises: { create: { exerciseId: id, position: 0 } },
      },
    });
    const result = await getProgression(USER_ID, id);
    expect(result).toEqual({
      exercise: { id, name: "Curl", unit: "KG", archived: false },
      points: [],
      summary: null,
    });
  });

  it("answers null for an Exercise that does not exist, or is another account's", async () => {
    const theirs = await exercise(OTHER_USER_ID, "Their bench");
    await log(OTHER_USER_ID, theirs, "2026-12-01", [[100, 5]]);
    expect(await getProgression(USER_ID, theirs)).toBeNull();
    expect(await getProgression(USER_ID, "no-such-exercise")).toBeNull();
  });

  it("answers null for ids that would otherwise read as filters", async () => {
    const id = await exercise(USER_ID, "Bench");
    await log(USER_ID, id, "2026-12-01", [[50, 8]]);
    for (const bad of [undefined, {}, { not: "" }, "", 5, null]) {
      expect(await getProgression(USER_ID, bad as never)).toBeNull();
    }
  });
});
