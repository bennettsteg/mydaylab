"use server";

import type { ActionResult } from "@/lib/actionResult";
import { revalidateExerciseViews } from "@/lib/fitness/exercises/revalidate";
import {
  archiveExercise as archiveExerciseRow,
  createExercise as createExerciseRow,
  deleteExercise as deleteExerciseRow,
  EXERCISE_NOT_FOUND,
  unarchiveExercise as unarchiveExerciseRow,
  updateExercise as updateExerciseRow,
} from "@/lib/fitness/exercises/store";
import type { ExerciseInput } from "@/lib/fitness/exercises/validation";
import { isId } from "@/lib/ids";
import { requireUserId } from "@/lib/session";

export async function createExercise(input: ExerciseInput): Promise<ActionResult> {
  const result = await createExerciseRow(await requireUserId(), input);
  if (result.ok) revalidateExerciseViews();
  return result;
}

export async function updateExercise(id: string, input: ExerciseInput): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(id)) return EXERCISE_NOT_FOUND;
  const result = await updateExerciseRow(userId, id, input);
  if (result.ok) revalidateExerciseViews();
  return result;
}

export async function archiveExercise(id: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(id)) return EXERCISE_NOT_FOUND;
  const result = await archiveExerciseRow(userId, id);
  if (result.ok) revalidateExerciseViews();
  return result;
}

export async function unarchiveExercise(id: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(id)) return EXERCISE_NOT_FOUND;
  const result = await unarchiveExerciseRow(userId, id);
  if (result.ok) revalidateExerciseViews();
  return result;
}

/** Deletes an Exercise that has no logged Sets; otherwise answers with a message offering Archive. */
export async function deleteExercise(id: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(id)) return EXERCISE_NOT_FOUND;
  const result = await deleteExerciseRow(userId, id);
  if (result.ok) revalidateExerciseViews();
  return result;
}
