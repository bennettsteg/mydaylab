import { unitLabel, type ExerciseUnit } from "@/lib/fitness/exercises/validation";

export function formatSetLine(weight: number, reps: number, unit: ExerciseUnit): string {
  return `${weight} ${unitLabel(unit)} × ${reps}`;
}

export function dayLogLabel(workoutName: string | null): string {
  return workoutName ?? "Freehand workout";
}
