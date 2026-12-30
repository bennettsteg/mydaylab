import type { ExerciseLists } from "@/lib/fitness/exercises/store";

export function defaultProgressExerciseId(exercises: ExerciseLists): string | undefined {
  const all = [...exercises.active, ...exercises.archived];
  return (all.find((exercise) => exercise.hasSets) ?? all[0])?.id;
}
