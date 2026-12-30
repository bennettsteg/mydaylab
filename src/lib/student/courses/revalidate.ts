import { revalidatePath } from "next/cache";

export function revalidateCourseViews(): void {
  revalidatePath("/student/courses", "layout");
  revalidatePath("/student/schedule");
  revalidatePath("/student/assignments");
  revalidatePath("/student/calendar");
  revalidatePath("/student");
}
