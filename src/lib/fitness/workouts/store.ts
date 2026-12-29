import type { ActionResult } from "@/lib/actionResult";
import { prisma } from "@/lib/db";
import type { ExerciseUnit } from "@/lib/fitness/exercises/validation";

import {
  parseWorkoutInput,
  WORKOUT_EXERCISE_MISSING_MESSAGE,
  type WorkoutInput,
} from "./validation";

/**
 * Database access for Workouts. Input is validated here (see `parseWorkoutInput`), and a Workout
 * that is not the user's behaves as if it did not exist. Callers pass ids that have already been
 * through `isId`.
 *
 * A Workout's Exercise list carries no `userId`, so it is only ever read or written through its
 * Workout, which is looked up with the user's id first. Nothing here touches Workout Logs: a Log
 * keeps its own copy of what it was started from.
 */

/** Another account's Workout gets the same answer as one that was never there. */
export const WORKOUT_NOT_FOUND: ActionResult = {
  ok: false,
  error: "That workout no longer exists.",
};

const EXERCISE_MISSING: ActionResult = { ok: false, error: WORKOUT_EXERCISE_MISSING_MESSAGE };

export interface WorkoutExerciseRow {
  id: string;
  name: string;
  unit: ExerciseUnit;
}

export interface WorkoutRow {
  id: string;
  name: string;
  /** In the Workout's order. */
  exercises: WorkoutExerciseRow[];
}

export async function listWorkouts(userId: string): Promise<WorkoutRow[]> {
  const workouts = await prisma.fitnessWorkout.findMany({
    where: { userId },
    include: {
      exercises: {
        orderBy: [{ position: "asc" }, { id: "asc" }],
        include: { exercise: { select: { id: true, name: true, unit: true } } },
      },
    },
  });

  return workouts
    .map((workout) => ({
      id: workout.id,
      name: workout.name,
      exercises: workout.exercises.map(({ exercise }) => ({
        id: exercise.id,
        name: exercise.name,
        unit: exercise.unit,
      })),
    }))
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id),
    );
}

/** Whether every id is one of the user's own, un-archived Exercises. */
async function allUsable(userId: string, exerciseIds: string[]): Promise<boolean> {
  if (exerciseIds.length === 0) return true;
  const count = await prisma.fitnessExercise.count({
    where: { id: { in: exerciseIds }, userId, archivedAt: null },
  });
  return count === exerciseIds.length;
}

const entries = (workoutId: string, exerciseIds: string[]) =>
  exerciseIds.map((exerciseId, position) => ({ workoutId, exerciseId, position }));

export async function createWorkout(userId: string, input: WorkoutInput): Promise<ActionResult> {
  const parsed = parseWorkoutInput(input);
  if (!parsed.ok) return parsed;
  if (!(await allUsable(userId, parsed.value.exerciseIds))) return EXERCISE_MISSING;

  await prisma.$transaction(async (tx) => {
    const { id } = await tx.fitnessWorkout.create({ data: { userId, name: parsed.value.name } });
    await tx.fitnessWorkoutExercise.createMany({ data: entries(id, parsed.value.exerciseIds) });
  });
  return { ok: true };
}

/**
 * Renames the Workout and replaces its Exercise list, which covers adding, removing and
 * reordering. If anything is refused nothing at all is saved.
 */
export async function updateWorkout(
  userId: string,
  id: string,
  input: WorkoutInput,
): Promise<ActionResult> {
  const parsed = parseWorkoutInput(input);
  if (!parsed.ok) return parsed;

  if ((await prisma.fitnessWorkout.count({ where: { id, userId } })) === 0) return WORKOUT_NOT_FOUND;
  if (!(await allUsable(userId, parsed.value.exerciseIds))) return EXERCISE_MISSING;

  return prisma.$transaction(async (tx): Promise<ActionResult> => {
    const { count } = await tx.fitnessWorkout.updateMany({
      where: { id, userId },
      data: { name: parsed.value.name },
    });
    if (count === 0) return WORKOUT_NOT_FOUND;
    await tx.fitnessWorkoutExercise.deleteMany({ where: { workoutId: id } });
    await tx.fitnessWorkoutExercise.createMany({ data: entries(id, parsed.value.exerciseIds) });
    return { ok: true };
  });
}

/** Deletes the Workout and its Exercise list. Exercises and Workout Logs are untouched. */
export async function deleteWorkout(userId: string, id: string): Promise<ActionResult> {
  const { count } = await prisma.fitnessWorkout.deleteMany({ where: { id, userId } });
  return count > 0 ? { ok: true } : WORKOUT_NOT_FOUND;
}
