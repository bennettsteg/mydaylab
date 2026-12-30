import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

const RUN = `${process.pid}-${Date.now()}`;
const A = `fitness-keys-a-${RUN}`;
const B = `fitness-keys-b-${RUN}`;

const FOREIGN_KEY_VIOLATION = { code: "P2003" };

let aExercise: string;
let bExercise: string;
let aWorkout: string;
let bWorkout: string;
let aLog: string;
let bLog: string;

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.user.createMany({ data: [{ id: A }, { id: B }] });
  aExercise = (await prisma.fitnessExercise.create({ data: { userId: A, name: "Alpha Press" } })).id;
  bExercise = (await prisma.fitnessExercise.create({ data: { userId: B, name: "Bravo Press" } })).id;
  aWorkout = (await prisma.fitnessWorkout.create({ data: { userId: A, name: "Alpha Day" } })).id;
  bWorkout = (await prisma.fitnessWorkout.create({ data: { userId: B, name: "Bravo Day" } })).id;
  const localDate = new Date("2026-01-05");
  aLog = (await prisma.fitnessWorkoutLog.create({ data: { userId: A, localDate } })).id;
  bLog = (await prisma.fitnessWorkoutLog.create({ data: { userId: B, localDate } })).id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.$disconnect();
});

const workoutEntry = (userId: string, workoutId: string, exerciseId: string) =>
  prisma.fitnessWorkoutExercise.create({ data: { userId, workoutId, exerciseId, position: 0 } });

const logEntry = (userId: string, logId: string, exerciseId: string) =>
  prisma.fitnessLogExercise.create({ data: { userId, logId, exerciseId, position: 0 } });

const set = (userId: string, logId: string, exerciseId: string) =>
  prisma.fitnessSet.create({ data: { userId, logId, exerciseId, position: 0, weight: 50, reps: 5 } });

describe("a Workout entry", () => {
  it("is accepted when the Workout and the Exercise are the stated owner's", async () => {
    await expect(workoutEntry(A, aWorkout, aExercise)).resolves.toMatchObject({ userId: A });
  });

  it("is rejected when it names another account's Exercise", async () => {
    await expect(workoutEntry(A, aWorkout, bExercise)).rejects.toMatchObject(FOREIGN_KEY_VIOLATION);
  });

  it("is rejected when it names another account's Workout", async () => {
    await expect(workoutEntry(A, bWorkout, aExercise)).rejects.toMatchObject(FOREIGN_KEY_VIOLATION);
  });

  it("is rejected when it states an owner that owns neither", async () => {
    await expect(workoutEntry(B, aWorkout, aExercise)).rejects.toMatchObject(FOREIGN_KEY_VIOLATION);
  });
});

describe("a Log entry", () => {
  it("is accepted when the Log and the Exercise are the stated owner's", async () => {
    await expect(logEntry(A, aLog, aExercise)).resolves.toMatchObject({ userId: A });
  });

  it("is rejected when it names another account's Exercise", async () => {
    await expect(logEntry(A, aLog, bExercise)).rejects.toMatchObject(FOREIGN_KEY_VIOLATION);
  });

  it("is rejected when it names another account's Log", async () => {
    await expect(logEntry(A, bLog, aExercise)).rejects.toMatchObject(FOREIGN_KEY_VIOLATION);
  });
});

describe("a Set", () => {
  it("is accepted when the Log and the Exercise are the stated owner's", async () => {
    await expect(set(A, aLog, aExercise)).resolves.toMatchObject({ userId: A });
  });

  it("is rejected when it names another account's Exercise", async () => {
    await expect(set(A, aLog, bExercise)).rejects.toMatchObject(FOREIGN_KEY_VIOLATION);
  });

  it("is rejected when it names another account's Log", async () => {
    await expect(set(A, bLog, aExercise)).rejects.toMatchObject(FOREIGN_KEY_VIOLATION);
  });
});

describe("deleting a parent", () => {
  beforeEach(async () => {
    await workoutEntry(A, aWorkout, aExercise);
    await logEntry(A, aLog, aExercise);
    await set(A, aLog, aExercise);
  });

  it("deleting an Exercise removes its Workout entries, Log entries and Sets", async () => {
    await prisma.fitnessExercise.delete({ where: { id: aExercise } });

    expect(await prisma.fitnessWorkoutExercise.count({ where: { workoutId: aWorkout } })).toBe(0);
    expect(await prisma.fitnessLogExercise.count({ where: { logId: aLog } })).toBe(0);
    expect(await prisma.fitnessSet.count({ where: { logId: aLog } })).toBe(0);
  });

  it("deleting a Workout removes its entries", async () => {
    await prisma.fitnessWorkout.delete({ where: { id: aWorkout } });

    expect(await prisma.fitnessWorkoutExercise.count({ where: { workoutId: aWorkout } })).toBe(0);
    expect(await prisma.fitnessExercise.count({ where: { id: aExercise } })).toBe(1);
  });

  it("deleting a Log removes its entries and Sets", async () => {
    await prisma.fitnessWorkoutLog.delete({ where: { id: aLog } });

    expect(await prisma.fitnessLogExercise.count({ where: { exerciseId: aExercise } })).toBe(0);
    expect(await prisma.fitnessSet.count({ where: { exerciseId: aExercise } })).toBe(0);
  });

  it("deleting a Workout only unlinks the Logs started from it", async () => {
    await prisma.fitnessWorkoutLog.update({
      where: { id: aLog },
      data: { workoutId: aWorkout, workoutName: "Alpha Day" },
    });

    await prisma.fitnessWorkout.delete({ where: { id: aWorkout } });

    const log = await prisma.fitnessWorkoutLog.findUnique({ where: { id: aLog } });
    expect(log).toMatchObject({ workoutId: null, workoutName: "Alpha Day", userId: A });
    expect(await prisma.fitnessSet.count({ where: { logId: aLog } })).toBe(1);
  });
});
