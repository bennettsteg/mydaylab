import { unitLabel, type ExerciseUnit } from "@/lib/fitness/exercises/validation";

/** "62.5 kg × 6": a ticked Set, with its weight in the Exercise's own unit. */
export function formatSetLine(weight: number, reps: number, unit: ExerciseUnit): string {
  return `${weight} ${unitLabel(unit)} × ${reps}`;
}

/** The heading of a Log on a day: its Workout's name as it was then, or "Freehand workout". */
export function dayLogLabel(workoutName: string | null): string {
  return workoutName ?? "Freehand workout";
}
