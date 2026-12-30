import type { ActionResult } from "@/lib/actionResult";
import { prisma } from "@/lib/db";
import type { Id } from "@/lib/ids";
import type { ExerciseUnit } from "@/lib/fitness/exercises/validation";
import { WORKOUT_NOT_FOUND } from "@/lib/fitness/shared";

import {
  parseWorkoutInput,
  WORKOUT_EXERCISE_MISSING_MESSAGE,
  type WorkoutInput,
} from "./validation";

const EXERCISE_MISSING: ActionResult = { ok: false, error: WORKOUT_EXERCISE_MISSING_MESSAGE };

export interface WorkoutExerciseRow {
  id: string;
  name: string;
  unit: ExerciseUnit;
}

export interface WorkoutRow {
  id: string;
  name: string;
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

async function areOwnUnarchivedExercises(userId: string, exerciseIds: Id[]): Promise<boolean> {
  if (exerciseIds.length === 0) return true;
  const count = await prisma.fitnessExercise.count({
    where: { id: { in: exerciseIds }, userId, archivedAt: null },
  });
  return count === exerciseIds.length;
}

const entries = (userId: string, workoutId: string, exerciseIds: string[]) =>
  exerciseIds.map((exerciseId, position) => ({ userId, workoutId, exerciseId, position }));

export async function createWorkout(userId: string, input: WorkoutInput): Promise<ActionResult> {
  const parsed = parseWorkoutInput(input);
  if (!parsed.ok) return parsed;
  if (!(await areOwnUnarchivedExercises(userId, parsed.value.exerciseIds))) return EXERCISE_MISSING;

  await prisma.$transaction(async (tx) => {
    const { id } = await tx.fitnessWorkout.create({ data: { userId, name: parsed.value.name } });
    await tx.fitnessWorkoutExercise.createMany({
      data: entries(userId, id, parsed.value.exerciseIds),
    });
  });
  return { ok: true };
}

export async function updateWorkout(
  userId: string,
  id: Id,
  input: WorkoutInput,
): Promise<ActionResult> {
  const parsed = parseWorkoutInput(input);
  if (!parsed.ok) return parsed;

  if ((await prisma.fitnessWorkout.count({ where: { id, userId } })) === 0) return WORKOUT_NOT_FOUND;
  if (!(await areOwnUnarchivedExercises(userId, parsed.value.exerciseIds))) return EXERCISE_MISSING;

  return prisma.$transaction(async (tx): Promise<ActionResult> => {
    const { count } = await tx.fitnessWorkout.updateMany({
      where: { id, userId },
      data: { name: parsed.value.name },
    });
    if (count === 0) return WORKOUT_NOT_FOUND;
    await tx.fitnessWorkoutExercise.deleteMany({ where: { workoutId: id } });
    await tx.fitnessWorkoutExercise.createMany({
      data: entries(userId, id, parsed.value.exerciseIds),
    });
    return { ok: true };
  });
}

export async function deleteWorkout(userId: string, id: Id): Promise<ActionResult> {
  const { count } = await prisma.fitnessWorkout.deleteMany({ where: { id, userId } });
  return count > 0 ? { ok: true } : WORKOUT_NOT_FOUND;
}
