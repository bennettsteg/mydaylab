export const DEFAULT_DUE_TIME = "23:59";

export function visibleAssignments<T extends { title: string; courseId: string; dueAt: string | Date }>(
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
