import type { ExerciseLists } from "@/lib/fitness/exercises/store";
import { asId, type Id } from "@/lib/ids";

export function defaultProgressExerciseId(exercises: ExerciseLists): Id | undefined {
  const all = [...exercises.active, ...exercises.archived];
  const chosen = (all.find((exercise) => exercise.hasSets) ?? all[0])?.id;
  return chosen === undefined ? undefined : asId(chosen);
}
