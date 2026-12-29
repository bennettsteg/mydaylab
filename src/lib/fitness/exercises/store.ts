import type { ActionResult } from "@/lib/actionResult";
import { prisma } from "@/lib/db";

import { exerciseIdsWithSets } from "./usage";
import {
  EXERCISE_HAS_SETS_MESSAGE,
  EXERCISE_NOT_FOUND_MESSAGE,
  EXERCISE_UNIT_LOCKED_MESSAGE,
  parseExerciseInput,
  type ExerciseInput,
  type ExerciseUnit,
} from "./validation";

/**
 * Database access for Exercises. Input is validated here (see `parseExerciseInput`), and an
 * Exercise that is not the user's behaves as if it did not exist. Callers pass ids that have
 * already been through `isId`.
 */

/** Another account's Exercise gets the same answer as one that was never there. */
export const EXERCISE_NOT_FOUND: ActionResult = {
  ok: false,
  error: EXERCISE_NOT_FOUND_MESSAGE,
};

const UNIT_LOCKED: ActionResult = { ok: false, error: EXERCISE_UNIT_LOCKED_MESSAGE };
const HAS_SETS: ActionResult = { ok: false, error: EXERCISE_HAS_SETS_MESSAGE };

export interface ExerciseRow {
  id: string;
  name: string;
  note: string | null;
  unit: ExerciseUnit;
  /** Whether any Set has been logged, which locks the unit and blocks deleting. */
  hasSets: boolean;
}

export interface ExerciseLists {
  /** What pickers and new Workouts offer. */
  active: ExerciseRow[];
  archived: ExerciseRow[];
}

const byName = (a: ExerciseRow, b: ExerciseRow) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id);

export async function listExercises(userId: string): Promise<ExerciseLists> {
  const exercises = await prisma.fitnessExercise.findMany({ where: { userId } });
  const withSets = await exerciseIdsWithSets(
    userId,
    exercises.map((exercise) => exercise.id),
  );

  const rows = exercises.map((exercise) => ({
    row: {
      id: exercise.id,
      name: exercise.name,
      note: exercise.note,
      unit: exercise.unit,
      hasSets: withSets.has(exercise.id),
    },
    archived: exercise.archivedAt !== null,
  }));
  return {
    active: rows.filter((r) => !r.archived).map((r) => r.row).sort(byName),
    archived: rows.filter((r) => r.archived).map((r) => r.row).sort(byName),
  };
}

export async function createExercise(userId: string, input: ExerciseInput): Promise<ActionResult> {
  const parsed = parseExerciseInput(input);
  if (!parsed.ok) return parsed;

  await prisma.fitnessExercise.create({ data: { userId, ...parsed.value } });
  return { ok: true };
}

/**
 * Renames and re-describes an Exercise. The unit changes only if the input names one, and only
 * while the Exercise has no Sets; otherwise nothing at all is saved.
 */
export async function updateExercise(
  userId: string,
  id: string,
  input: ExerciseInput,
): Promise<ActionResult> {
  const parsed = parseExerciseInput(input);
  if (!parsed.ok) return parsed;

  const existing = await prisma.fitnessExercise.findFirst({ where: { id, userId } });
  if (!existing) return EXERCISE_NOT_FOUND;

  const changesUnit = input.unit !== undefined && parsed.value.unit !== existing.unit;
  if (changesUnit && (await exerciseIdsWithSets(userId, [id])).has(id)) return UNIT_LOCKED;

  const { count } = await prisma.fitnessExercise.updateMany({
    where: { id, userId },
    data: {
      name: parsed.value.name,
      note: parsed.value.note,
      ...(changesUnit ? { unit: parsed.value.unit } : {}),
    },
  });
  return count > 0 ? { ok: true } : EXERCISE_NOT_FOUND;
}

/**
 * Hides the Exercise from pickers and takes it out of every Workout that lists it (unarchiving
 * does not put it back); Logs and Progress that use it are untouched.
 */
export async function archiveExercise(userId: string, id: string): Promise<ActionResult> {
  const count = await prisma.$transaction(async (tx) => {
    const { count } = await tx.fitnessExercise.updateMany({
      where: { id, userId, archivedAt: null },
      data: { archivedAt: new Date() },
    });
    if (count > 0) {
      await tx.fitnessWorkoutExercise.deleteMany({
        where: { exerciseId: id, workout: { userId } },
      });
    }
    return count;
  });
  if (count > 0) return { ok: true };
  // Nothing changed: either it was already archived (fine) or it isn't this account's.
  return (await prisma.fitnessExercise.count({ where: { id, userId } })) > 0
    ? { ok: true }
    : EXERCISE_NOT_FOUND;
}

export async function unarchiveExercise(userId: string, id: string): Promise<ActionResult> {
  const { count } = await prisma.fitnessExercise.updateMany({
    where: { id, userId },
    data: { archivedAt: null },
  });
  return count > 0 ? { ok: true } : EXERCISE_NOT_FOUND;
}

/** Deletes an Exercise that has never been logged; one with Sets is refused with an offer to archive. */
export async function deleteExercise(userId: string, id: string): Promise<ActionResult> {
  const existing = await prisma.fitnessExercise.count({ where: { id, userId } });
  if (existing === 0) return EXERCISE_NOT_FOUND;
  if ((await exerciseIdsWithSets(userId, [id])).has(id)) return HAS_SETS;

  const { count } = await prisma.fitnessExercise.deleteMany({ where: { id, userId } });
  return count > 0 ? { ok: true } : EXERCISE_NOT_FOUND;
}
