"use server";

import type { ActionResult } from "@/lib/actionResult";
import { revalidateLogViews } from "@/lib/fitness/logs/revalidate";
import {
  addExerciseToLog as addExerciseToLogRow,
  deleteLog as deleteLogRow,
  deleteSet as deleteSetRow,
  getPreviousSets as getPreviousSetsRow,
  LOG_NOT_FOUND,
  LOG_OR_EXERCISE_NOT_FOUND,
  removeExerciseFromLog as removeExerciseFromLogRow,
  saveSet as saveSetRow,
  SET_NOT_FOUND,
  startLog as startLogRow,
  type SaveSetResult,
  type StartLogResult,
} from "@/lib/fitness/logs/store";
import { WORKOUT_NOT_FOUND } from "@/lib/fitness/shared";
import type { PreviousSet } from "@/lib/fitness/logs/prefill";
import type { SetInput } from "@/lib/fitness/logs/validation";
import { isId } from "@/lib/ids";
import { requireUserId } from "@/lib/session";

/**
 * Starts a Workout Log for `input.date`, or today in the Account's timezone: freehand, or from
 * the Workout `input.workoutId`, whose Exercises and name it copies.
 */
export async function startLog(input: { date?: string; workoutId?: string }): Promise<StartLogResult> {
  const userId = await requireUserId();
  const workoutId = input?.workoutId;
  if (workoutId !== undefined && workoutId !== null && !isId(workoutId)) return WORKOUT_NOT_FOUND;
  const result = await startLogRow(userId, input);
  if (result.ok) revalidateLogViews();
  return result;
}

export type PreviousSetsResult =
  | { ok: true; previous: PreviousSet[] }
  | { ok: false; error: string };

/**
 * Last time's Sets of one Exercise, for the Previous column and draft rows of an Exercise just
 * added to a Log. (A Log opened from the page gets them with the page.)
 */
export async function getPreviousSets(
  logId: string,
  exerciseId: string,
): Promise<PreviousSetsResult> {
  const userId = await requireUserId();
  if (!isId(logId) || !isId(exerciseId)) return LOG_OR_EXERCISE_NOT_FOUND;
  const found = await getPreviousSetsRow(userId, logId, [exerciseId]);
  if (!found) return LOG_OR_EXERCISE_NOT_FOUND;
  return { ok: true, previous: found[exerciseId] ?? [] };
}

export async function addExerciseToLog(logId: string, exerciseId: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(logId) || !isId(exerciseId)) return LOG_OR_EXERCISE_NOT_FOUND;
  const result = await addExerciseToLogRow(userId, logId, exerciseId);
  if (result.ok) revalidateLogViews();
  return result;
}

export async function removeExerciseFromLog(
  logId: string,
  exerciseId: string,
): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(logId) || !isId(exerciseId)) return LOG_OR_EXERCISE_NOT_FOUND;
  const result = await removeExerciseFromLogRow(userId, logId, exerciseId);
  if (result.ok) revalidateLogViews();
  return result;
}

/** Ticking a Set row saves it; the answer carries the id that unticking deletes. */
export async function saveSet(
  logId: string,
  exerciseId: string,
  input: SetInput,
): Promise<SaveSetResult> {
  const userId = await requireUserId();
  if (!isId(logId) || !isId(exerciseId)) return LOG_OR_EXERCISE_NOT_FOUND;
  const result = await saveSetRow(userId, logId, exerciseId, input);
  if (result.ok) revalidateLogViews();
  return result;
}

/** Unticking a Set row deletes it. */
export async function deleteSet(setId: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(setId)) return SET_NOT_FOUND;
  const result = await deleteSetRow(userId, setId);
  if (result.ok) revalidateLogViews();
  return result;
}

export async function deleteLog(logId: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(logId)) return LOG_NOT_FOUND;
  const result = await deleteLogRow(userId, logId);
  if (result.ok) revalidateLogViews();
  return result;
}
