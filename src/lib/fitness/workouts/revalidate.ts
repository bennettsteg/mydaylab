import { revalidatePath } from "next/cache";

/**
 * Re-renders every Fitness page that shows Workouts (the Log page offers them to start from)
 * after one is added, edited or deleted. Call from a server action.
 */
export function revalidateWorkoutViews(): void {
  revalidatePath("/fitness/workouts");
  revalidatePath("/fitness/log");
  revalidatePath("/fitness");
}
