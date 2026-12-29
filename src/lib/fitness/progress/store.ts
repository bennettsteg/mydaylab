import { prisma } from "@/lib/db";
import type { ExerciseUnit } from "@/lib/fitness/exercises/validation";
import { dateOnly } from "@/lib/fitness/shared";
import { isId } from "@/lib/ids";

import { buildProgression, type Progression } from "./progression";

/**
 * The Progress read: one Exercise's Progression. Sets carry no `userId`, so both queries go
 * through the owner (the Exercise's, and the Set's Log's). Another account's Exercise, an unknown
 * id and a value that isn't an id all answer `null`, which the page shows as a plain 404.
 * Archived Exercises are charted like any other. Weights come back in the Exercise's own unit
 * exactly as entered. A Log with no Sets of the Exercise contributes no point.
 */

export interface ProgressExercise {
  id: string;
  name: string;
  unit: ExerciseUnit;
  archived: boolean;
}

export interface ExerciseProgression extends Progression {
  exercise: ProgressExercise;
}

export async function getProgression(
  userId: string,
  exerciseId: string,
): Promise<ExerciseProgression | null> {
  if (!isId(exerciseId)) return null;

  const exercise = await prisma.fitnessExercise.findFirst({ where: { id: exerciseId, userId } });
  if (!exercise) return null;

  const sets = await prisma.fitnessSet.findMany({
    where: { exerciseId, log: { userId } },
    select: {
      id: true,
      logId: true,
      weight: true,
      reps: true,
      log: { select: { localDate: true, createdAt: true } },
    },
  });

  return {
    exercise: {
      id: exercise.id,
      name: exercise.name,
      unit: exercise.unit,
      archived: exercise.archivedAt !== null,
    },
    ...buildProgression(
      sets.map((set) => ({
        id: set.id,
        logId: set.logId,
        logDate: dateOnly(set.log.localDate),
        logCreatedAt: set.log.createdAt,
        weight: set.weight.toNumber(),
        reps: set.reps,
      })),
    ),
  };
}
