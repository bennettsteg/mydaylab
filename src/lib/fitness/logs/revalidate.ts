import { revalidatePath } from "next/cache";

export function revalidateLogViews(): void {
  revalidatePath("/fitness/log");
  revalidatePath("/fitness/progress");
  revalidatePath("/fitness/exercises");
  revalidatePath("/fitness");
}
