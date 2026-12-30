import { revalidatePath } from "next/cache";

export function revalidateWorkoutViews(): void {
  revalidatePath("/fitness/workouts");
  revalidatePath("/fitness/log");
  revalidatePath("/fitness");
}
