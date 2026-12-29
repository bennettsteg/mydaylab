import { EXERCISE_NOT_FOUND_MESSAGE } from "@/lib/fitness/exercises/validation";
import { isId } from "@/lib/ids";

/**
 * Pure validation of Workout input, shared by the server actions. A Workout is a name and an
 * ordered list of Exercises, nothing else: no weights, reps or targets. Input comes from the
 * client, so anything may arrive whatever the TypeScript types say.
 */

export const WORKOUT_NAME_MAX = 80;
export const WORKOUT_EXERCISES_MAX = 40;

/**
 * Said for any Exercise that can't go in the Workout (another account's, deleted, archived, or an
 * id that isn't one), so the answer never tells those apart.
 */
export const WORKOUT_EXERCISE_MISSING_MESSAGE = EXERCISE_NOT_FOUND_MESSAGE;

export interface WorkoutInput {
  name: string;
  /** The Workout's Exercises, in order. Replaces the whole list when updating. */
  exerciseIds: string[];
}

export interface ParsedWorkout {
  name: string;
  exerciseIds: string[];
}

export type ParseWorkoutResult = { ok: true; value: ParsedWorkout } | { ok: false; error: string };

export function parseWorkoutInput(input: WorkoutInput): ParseWorkoutResult {
  if (typeof input !== "object" || input === null) {
    return { ok: false, error: "Enter a workout name." };
  }
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) return { ok: false, error: "Enter a workout name." };
  if (name.length > WORKOUT_NAME_MAX) {
    return { ok: false, error: `Keep the name to ${WORKOUT_NAME_MAX} characters or fewer.` };
  }

  const ids: unknown = input.exerciseIds;
  if (!Array.isArray(ids) || !ids.every(isId)) {
    return { ok: false, error: WORKOUT_EXERCISE_MISSING_MESSAGE };
  }
  if (ids.length > WORKOUT_EXERCISES_MAX) {
    return { ok: false, error: `A workout can hold up to ${WORKOUT_EXERCISES_MAX} exercises.` };
  }
  if (new Set(ids).size !== ids.length) {
    return { ok: false, error: "An exercise can only be in a workout once." };
  }

  return { ok: true, value: { name, exerciseIds: [...ids] } };
}
