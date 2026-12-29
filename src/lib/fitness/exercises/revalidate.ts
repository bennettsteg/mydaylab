import { revalidatePath } from "next/cache";

/**
 * Re-renders every Fitness page that shows Exercises (a rename or an archive reaches Workouts,
 * Logs and Progress) after one is added, edited, archived or deleted. Call from a server action.
 */
export function revalidateExerciseViews(): void {
  revalidatePath("/fitness/exercises");
  revalidatePath("/fitness/workouts");
  revalidatePath("/fitness/log");
  revalidatePath("/fitness/progress");
  revalidatePath("/fitness");
}
