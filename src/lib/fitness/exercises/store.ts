import type { Prisma } from "@/generated/prisma/client";
import type { ActionResult } from "@/lib/actionResult";
import { prisma } from "@/lib/db";
import type { Id } from "@/lib/ids";

import { exerciseIdsWithSets } from "./usage";
import {
  EXERCISE_HAS_SETS_MESSAGE,
  EXERCISE_NOT_FOUND_MESSAGE,
  EXERCISE_UNIT_LOCKED_MESSAGE,
  parseExerciseInput,
  type ExerciseInput,
  type ExerciseUnit,
} from "./validation";

export const EXERCISE_NOT_FOUND: ActionResult = {
  ok: false,
  error: EXERCISE_NOT_FOUND_MESSAGE,
};

const UNIT_LOCKED: ActionResult = { ok: false, error: EXERCISE_UNIT_LOCKED_MESSAGE };
export type DeleteExerciseResult =
  | { ok: true }
  | { ok: false; error: string; reason?: "has-sets" };

const HAS_SETS: DeleteExerciseResult = {
  ok: false,
  error: EXERCISE_HAS_SETS_MESSAGE,
  reason: "has-sets",
};

export interface ExerciseRow {
  id: string;
  name: string;
  note: string | null;
  unit: ExerciseUnit;
  hasSets: boolean;
}

export interface ExerciseLists {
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

export async function updateExercise(
  userId: string,
  id: Id,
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

async function ownsExercise(userId: string, id: Id): Promise<boolean> {
  return (await prisma.fitnessExercise.count({ where: { id, userId } })) > 0;
}

function removeFromEveryWorkout(tx: Prisma.TransactionClient, userId: string, id: Id) {
  return tx.fitnessWorkoutExercise.deleteMany({ where: { exerciseId: id, workout: { userId } } });
}

export async function archiveExercise(userId: string, id: Id): Promise<ActionResult> {
  const archivedNow = await prisma.$transaction(async (tx) => {
    const { count } = await tx.fitnessExercise.updateMany({
      where: { id, userId, archivedAt: null },
      data: { archivedAt: new Date() },
    });
    if (count > 0) await removeFromEveryWorkout(tx, userId, id);
    return count > 0;
  });
  return archivedNow || (await ownsExercise(userId, id)) ? { ok: true } : EXERCISE_NOT_FOUND;
}

export async function unarchiveExercise(userId: string, id: Id): Promise<ActionResult> {
  const { count } = await prisma.fitnessExercise.updateMany({
    where: { id, userId },
    data: { archivedAt: null },
  });
  return count > 0 ? { ok: true } : EXERCISE_NOT_FOUND;
}

export async function deleteExercise(userId: string, id: Id): Promise<DeleteExerciseResult> {
  if (!(await ownsExercise(userId, id))) return EXERCISE_NOT_FOUND;
  if ((await exerciseIdsWithSets(userId, [id])).has(id)) return HAS_SETS;

  const { count } = await prisma.fitnessExercise.deleteMany({ where: { id, userId } });
  return count > 0 ? { ok: true } : EXERCISE_NOT_FOUND;
}
