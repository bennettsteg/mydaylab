import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import {
  archiveExercise,
  deleteExercise,
  unarchiveExercise,
  updateExercise,
} from "@/lib/fitness/exercises/store";
import { WORKOUT_NOT_FOUND } from "@/lib/fitness/shared";

import {
  createWorkout,
  deleteWorkout,
  listWorkouts,
  updateWorkout,
} from "./store";
import { WORKOUT_EXERCISE_MISSING_MESSAGE } from "./validation";

// Live-database tests (needs a reachable DATABASE_URL): dedicated users are created in setup and
// deleted in teardown, which cascades to everything the tests create.
const USER_ID = `fitness-workout-test-${process.pid}-${Date.now()}`;
const OTHER_USER_ID = `fitness-workout-other-${process.pid}-${Date.now()}`;

const MISSING = { ok: false, error: WORKOUT_EXERCISE_MISSING_MESSAGE };

const addExercise = async (userId: string, name: string, unit: "KG" | "LB" = "KG") =>
  (await prisma.fitnessExercise.create({ data: { userId, name, unit } })).id;

const workoutNamed = async (userId: string, name: string) => {
  const found = (await listWorkouts(userId)).find((w) => w.name === name);
  if (!found) throw new Error(`no workout ${name}`);
  return found;
};

const exerciseNames = async (userId: string, workoutName: string) =>
  (await workoutNamed(userId, workoutName)).exercises.map((e) => e.name);

let bench: string;
let squat: string;
let row: string;

beforeAll(async () => {
  await prisma.user.createMany({ data: [{ id: USER_ID }, { id: OTHER_USER_ID }] });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.fitnessWorkout.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.fitnessExercise.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
  bench = await addExercise(USER_ID, "Bench Press");
  squat = await addExercise(USER_ID, "Squat", "LB");
  row = await addExercise(USER_ID, "Row");
});

describe("createWorkout and listWorkouts", () => {
  it("saves a Workout with its Exercises in the order given", async () => {
    expect(await createWorkout(USER_ID, { name: "  Push day ", exerciseIds: [row, bench] })).toEqual(
      { ok: true },
    );

    const [workout] = await listWorkouts(USER_ID);
    expect(workout.name).toBe("Push day");
    expect(workout.exercises).toEqual([
      { id: row, name: "Row", unit: "KG" },
      { id: bench, name: "Bench Press", unit: "KG" },
    ]);
  });

  it("allows an empty Workout, and lists Workouts by name", async () => {
    await createWorkout(USER_ID, { name: "Pull day", exerciseIds: [] });
    await createWorkout(USER_ID, { name: "Leg day", exerciseIds: [squat] });

    const workouts = await listWorkouts(USER_ID);
    expect(workouts.map((w) => w.name)).toEqual(["Leg day", "Pull day"]);
    expect(workouts[1].exercises).toEqual([]);
  });

  it("stores no weights, reps or targets: only the name and the Exercise list", async () => {
    await createWorkout(USER_ID, { name: "Push day", exerciseIds: [bench] });
    const [workout] = await listWorkouts(USER_ID);
    expect(Object.keys(workout).sort()).toEqual(["exercises", "id", "name"]);
    expect(Object.keys(workout.exercises[0]).sort()).toEqual(["id", "name", "unit"]);
  });

  it("refuses an invalid name and saves nothing", async () => {
    expect(await createWorkout(USER_ID, { name: "  ", exerciseIds: [bench] })).toEqual({
      ok: false,
      error: "Enter a workout name.",
    });
    expect(await listWorkouts(USER_ID)).toEqual([]);
  });

  it("refuses an archived Exercise, saving nothing", async () => {
    await archiveExercise(USER_ID, row);
    expect(await createWorkout(USER_ID, { name: "Push", exerciseIds: [bench, row] })).toEqual(
      MISSING,
    );
    expect(await listWorkouts(USER_ID)).toEqual([]);
  });

  it("refuses another account's Exercise and one that doesn't exist, saving nothing", async () => {
    const theirs = await addExercise(OTHER_USER_ID, "Their Press");
    expect(await createWorkout(USER_ID, { name: "Push", exerciseIds: [bench, theirs] })).toEqual(
      MISSING,
    );
    expect(await createWorkout(USER_ID, { name: "Push", exerciseIds: ["no-such-id"] })).toEqual(
      MISSING,
    );
    expect(await listWorkouts(USER_ID)).toEqual([]);
    expect(await listWorkouts(OTHER_USER_ID)).toEqual([]);
  });

  it("shows an Exercise's new name and unit, as it is the same Exercise", async () => {
    await createWorkout(USER_ID, { name: "Push day", exerciseIds: [bench] });
    await updateExercise(USER_ID, bench, { name: "Flat Bench", unit: "LB" });
    expect((await listWorkouts(USER_ID))[0].exercises).toEqual([
      { id: bench, name: "Flat Bench", unit: "LB" },
    ]);
  });
});

describe("updateWorkout", () => {
  beforeEach(async () => {
    await createWorkout(USER_ID, { name: "Push day", exerciseIds: [bench, squat, row] });
  });

  it("renames the Workout", async () => {
    const { id } = await workoutNamed(USER_ID, "Push day");
    expect(await updateWorkout(USER_ID, id, { name: "Upper", exerciseIds: [bench, squat, row] })).toEqual(
      { ok: true },
    );
    expect(await exerciseNames(USER_ID, "Upper")).toEqual(["Bench Press", "Squat", "Row"]);
  });

  it("reorders, adds and removes Exercises in one save", async () => {
    const extra = await addExercise(USER_ID, "Curl");
    const { id } = await workoutNamed(USER_ID, "Push day");

    await updateWorkout(USER_ID, id, { name: "Push day", exerciseIds: [row, extra, bench] });
    expect(await exerciseNames(USER_ID, "Push day")).toEqual(["Row", "Curl", "Bench Press"]);

    await updateWorkout(USER_ID, id, { name: "Push day", exerciseIds: [bench] });
    expect(await exerciseNames(USER_ID, "Push day")).toEqual(["Bench Press"]);

    await updateWorkout(USER_ID, id, { name: "Push day", exerciseIds: [] });
    expect(await exerciseNames(USER_ID, "Push day")).toEqual([]);
  });

  it("changes only that Workout", async () => {
    await createWorkout(USER_ID, { name: "Pull day", exerciseIds: [row] });
    const { id } = await workoutNamed(USER_ID, "Push day");
    await updateWorkout(USER_ID, id, { name: "Push day", exerciseIds: [bench] });
    expect(await exerciseNames(USER_ID, "Pull day")).toEqual(["Row"]);
  });

  it("refuses an archived or foreign Exercise and changes nothing", async () => {
    const theirs = await addExercise(OTHER_USER_ID, "Their Press");
    const { id } = await workoutNamed(USER_ID, "Push day");
    await archiveExercise(USER_ID, squat); // removes it from the Workout

    expect(await updateWorkout(USER_ID, id, { name: "Changed", exerciseIds: [bench, squat] })).toEqual(
      MISSING,
    );
    expect(await updateWorkout(USER_ID, id, { name: "Changed", exerciseIds: [bench, theirs] })).toEqual(
      MISSING,
    );
    expect(await exerciseNames(USER_ID, "Push day")).toEqual(["Bench Press", "Row"]);
  });

  it("answers a Workout that isn't the user's as a nonexistent one", async () => {
    const { id } = await workoutNamed(USER_ID, "Push day");
    expect(await updateWorkout(OTHER_USER_ID, id, { name: "Mine now", exerciseIds: [] })).toEqual(
      WORKOUT_NOT_FOUND,
    );
    expect(await updateWorkout(USER_ID, "no-such-id", { name: "x", exerciseIds: [] })).toEqual(
      WORKOUT_NOT_FOUND,
    );
    expect(await exerciseNames(USER_ID, "Push day")).toEqual(["Bench Press", "Squat", "Row"]);
  });
});

describe("deleteWorkout", () => {
  it("deletes the Workout and its list, and leaves the Exercises", async () => {
    await createWorkout(USER_ID, { name: "Push day", exerciseIds: [bench, row] });
    await createWorkout(USER_ID, { name: "Pull day", exerciseIds: [row] });
    const { id } = await workoutNamed(USER_ID, "Push day");

    expect(await deleteWorkout(USER_ID, id)).toEqual({ ok: true });

    expect((await listWorkouts(USER_ID)).map((w) => w.name)).toEqual(["Pull day"]);
    expect(await prisma.fitnessExercise.count({ where: { userId: USER_ID } })).toBe(3);
    expect(await prisma.fitnessWorkoutExercise.count({ where: { exerciseId: bench } })).toBe(0);
    expect(await prisma.fitnessWorkoutExercise.count({ where: { exerciseId: row } })).toBe(1);
  });

  it("answers another account's Workout, a deleted one and a made-up id the same way", async () => {
    await createWorkout(USER_ID, { name: "Push day", exerciseIds: [bench] });
    const { id } = await workoutNamed(USER_ID, "Push day");

    expect(await deleteWorkout(OTHER_USER_ID, id)).toEqual(WORKOUT_NOT_FOUND);
    expect(await deleteWorkout(USER_ID, "no-such-id")).toEqual(WORKOUT_NOT_FOUND);
    expect(await listWorkouts(USER_ID)).toHaveLength(1);

    expect(await deleteWorkout(USER_ID, id)).toEqual({ ok: true });
    expect(await deleteWorkout(USER_ID, id)).toEqual(WORKOUT_NOT_FOUND);
  });
});

describe("deleting an Exercise", () => {
  it("takes it out of the Workouts that list it", async () => {
    await createWorkout(USER_ID, { name: "Push day", exerciseIds: [bench, row] });
    expect(await deleteExercise(USER_ID, bench)).toEqual({ ok: true });
    expect(await exerciseNames(USER_ID, "Push day")).toEqual(["Row"]);
  });
});

describe("archiving an Exercise", () => {
  it("removes it from every Workout that lists it, leaving the rest as it was", async () => {
    await createWorkout(USER_ID, { name: "Push day", exerciseIds: [bench, squat, row] });
    await createWorkout(USER_ID, { name: "Pull day", exerciseIds: [row, squat] });
    await createWorkout(USER_ID, { name: "Arms", exerciseIds: [row] });

    expect(await archiveExercise(USER_ID, squat)).toEqual({ ok: true });

    expect(await exerciseNames(USER_ID, "Push day")).toEqual(["Bench Press", "Row"]);
    expect(await exerciseNames(USER_ID, "Pull day")).toEqual(["Row"]);
    expect(await exerciseNames(USER_ID, "Arms")).toEqual(["Row"]);
    // The Exercise itself is only archived, not deleted.
    expect(await prisma.fitnessExercise.count({ where: { id: squat } })).toBe(1);
  });

  it("does not put it back when it is unarchived", async () => {
    await createWorkout(USER_ID, { name: "Push day", exerciseIds: [bench, squat] });
    await archiveExercise(USER_ID, squat);
    await unarchiveExercise(USER_ID, squat);

    expect(await exerciseNames(USER_ID, "Push day")).toEqual(["Bench Press"]);

    // ...but it can be added again by hand.
    const { id } = await workoutNamed(USER_ID, "Push day");
    expect(await updateWorkout(USER_ID, id, { name: "Push day", exerciseIds: [bench, squat] })).toEqual(
      { ok: true },
    );
    expect(await exerciseNames(USER_ID, "Push day")).toEqual(["Bench Press", "Squat"]);
  });

  it("leaves another account's Workouts alone", async () => {
    // Another account can't list this Exercise, but make sure the cleanup never reaches past
    // the owner: a Workout row of theirs that somehow lists it is not touched by someone else's
    // archive attempt.
    const theirs = await addExercise(OTHER_USER_ID, "Their Press");
    await createWorkout(OTHER_USER_ID, { name: "Their day", exerciseIds: [theirs] });

    expect(await archiveExercise(USER_ID, theirs)).toEqual({
      ok: false,
      error: "That exercise no longer exists.",
    });
    expect(await exerciseNames(OTHER_USER_ID, "Their day")).toEqual(["Their Press"]);
  });
});
