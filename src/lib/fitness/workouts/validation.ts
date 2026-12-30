import { EXERCISE_NOT_FOUND_MESSAGE } from "@/lib/fitness/exercises/validation";
import { type Id, isId } from "@/lib/ids";

export const WORKOUT_NAME_MAX = 80;
export const WORKOUT_EXERCISES_MAX = 40;

export const WORKOUT_EXERCISE_MISSING_MESSAGE = EXERCISE_NOT_FOUND_MESSAGE;

export interface WorkoutInput {
  name: string;
  exerciseIds: string[];
}

export interface ParsedWorkout {
  name: string;
  exerciseIds: Id[];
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
