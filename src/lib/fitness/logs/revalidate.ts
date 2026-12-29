import { revalidatePath } from "next/cache";

/**
 * Re-renders the Fitness pages that read Workout Logs after one is started, edited or deleted.
 * The logging screen itself keeps its own state, so it is not listed. Call from a server action.
 */
export function revalidateLogViews(): void {
  revalidatePath("/fitness/log");
  revalidatePath("/fitness/progress");
  revalidatePath("/fitness/exercises"); // a first Set locks an Exercise's unit and its delete
  revalidatePath("/fitness");
}
