import { revalidatePath } from "next/cache";

export function revalidateExerciseViews(): void {
  revalidatePath("/fitness/exercises");
  revalidatePath("/fitness/workouts");
  revalidatePath("/fitness/log");
  revalidatePath("/fitness/progress");
  revalidatePath("/fitness");
}
