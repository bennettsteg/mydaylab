import { prisma } from "@/lib/db";
import type { ExerciseUnit } from "@/lib/fitness/exercises/validation";
import { dayOfUtcMidnight } from "@/lib/fitness/plainDay";
import { isId } from "@/lib/ids";

import { buildProgression, type Progression } from "./progression";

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
        logDate: dayOfUtcMidnight(set.log.localDate),
        logCreatedAt: set.log.createdAt,
        weight: set.weight.toNumber(),
        reps: set.reps,
      })),
    ),
  };
}
