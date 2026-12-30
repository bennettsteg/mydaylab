import { type IsoInstant, localDate } from "@/lib/time";

export const DEFAULT_DUE_TIME = "23:59";

export function newAssignmentValues(
  courses: { id: string }[],
  preselectedCourseId: string | null,
  now: Date,
  timeZone: string,
) {
  return {
    title: "",
    courseId: preselectedCourseId ?? (courses.length === 1 ? courses[0].id : ""),
    day: localDate(now, timeZone),
    time: DEFAULT_DUE_TIME,
    notes: "",
  };
}

export function visibleAssignments<T extends { title: string; courseId: string; dueAt: IsoInstant | Date }>(
  assignments: T[],
  courseId: string | null,
): T[] {
  return assignments
    .filter((a) => courseId === null || a.courseId === courseId)
    .sort(
      (a, b) =>
        new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime() || a.title.localeCompare(b.title),
    );
}
