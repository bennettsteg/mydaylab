"use server";

import type { ActionResult } from "@/lib/actionResult";
import { WORKOUT_NOT_FOUND } from "@/lib/fitness/shared";
import { revalidateWorkoutViews } from "@/lib/fitness/workouts/revalidate";
import {
  createWorkout as createWorkoutRow,
  deleteWorkout as deleteWorkoutRow,
  updateWorkout as updateWorkoutRow,
} from "@/lib/fitness/workouts/store";
import {
  WORKOUT_EXERCISE_MISSING_MESSAGE,
  type WorkoutInput,
} from "@/lib/fitness/workouts/validation";
import { isId } from "@/lib/ids";
import { requireUserId } from "@/lib/session";

/** The Exercise ids inside the input are client ids too: each must pass `isId` before any query. */
const hasBadExerciseId = (input: WorkoutInput): boolean => {
  const ids: unknown = input?.exerciseIds;
  return !Array.isArray(ids) || !ids.every(isId);
};

const EXERCISE_MISSING: ActionResult = { ok: false, error: WORKOUT_EXERCISE_MISSING_MESSAGE };

export async function createWorkout(input: WorkoutInput): Promise<ActionResult> {
  const userId = await requireUserId();
  if (hasBadExerciseId(input)) return EXERCISE_MISSING;
  const result = await createWorkoutRow(userId, input);
  if (result.ok) revalidateWorkoutViews();
  return result;
}

/** Renames the Workout and replaces its Exercise list (adding, removing and reordering). */
export async function updateWorkout(id: string, input: WorkoutInput): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(id)) return WORKOUT_NOT_FOUND;
  if (hasBadExerciseId(input)) return EXERCISE_MISSING;
  const result = await updateWorkoutRow(userId, id, input);
  if (result.ok) revalidateWorkoutViews();
  return result;
}

export async function deleteWorkout(id: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(id)) return WORKOUT_NOT_FOUND;
  const result = await deleteWorkoutRow(userId, id);
  if (result.ok) revalidateWorkoutViews();
  return result;
}
