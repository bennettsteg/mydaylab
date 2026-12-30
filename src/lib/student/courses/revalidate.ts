import { revalidatePath } from "next/cache";

const COURSE_LIST_AND_DETAIL_PAGES = "/student/courses";

export function revalidateCourseViews(): void {
  revalidatePath(COURSE_LIST_AND_DETAIL_PAGES, "layout");
  revalidatePath("/student/schedule");
  revalidatePath("/student/assignments");
  revalidatePath("/student/calendar");
  revalidatePath("/student");
}
