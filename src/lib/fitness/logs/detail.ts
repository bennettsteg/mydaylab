import type { ExerciseUnit } from "@/lib/fitness/exercises/validation";
import { dayOfUtcMidnight } from "@/lib/time";

import type { LogDetail } from "./store";

interface ListedExercise {
  exerciseId: string;
  exercise: { name: string; unit: ExerciseUnit; archivedAt: Date | null };
}

interface RecordedSet {
  id: string;
  exerciseId: string;
  weight: { toNumber(): number };
  reps: number;
}

export function toLogDetail(log: {
  id: string;
  localDate: Date;
  workoutName: string | null;
  exercises: ListedExercise[];
  sets: RecordedSet[];
}): LogDetail {
  return {
    id: log.id,
    date: dayOfUtcMidnight(log.localDate),
    workoutName: log.workoutName,
    exercises: log.exercises.map((entry) => ({
      exerciseId: entry.exerciseId,
      name: entry.exercise.name,
      unit: entry.exercise.unit,
      archived: entry.exercise.archivedAt !== null,
      sets: log.sets
        .filter((set) => set.exerciseId === entry.exerciseId)
        .map((set) => ({ id: set.id, weight: set.weight.toNumber(), reps: set.reps })),
    })),
  };
}

export function exerciseNamesAndSetCount(log: {
  exercises: { exerciseId: string; exercise: { name: string } }[];
  sets: { exerciseId: string }[];
}): { exerciseNames: string[]; setCount: number } {
  const used = new Set(log.sets.map((set) => set.exerciseId));
  return {
    exerciseNames: log.exercises
      .filter((entry) => log.sets.length === 0 || used.has(entry.exerciseId))
      .map((entry) => entry.exercise.name),
    setCount: log.sets.length,
  };
}
