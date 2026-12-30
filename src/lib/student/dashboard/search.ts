export interface SearchableCourse {
  id: string;
  name: string;
  code: string | null;
}

export interface SearchableAssignment {
  id: string;
  title: string;
  courseId: string;
}

export interface SearchResult {
  kind: "course" | "assignment";
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export const DEFAULT_SEARCH_LIMIT = 8;

export function searchDashboard(
  query: string,
  assignments: SearchableAssignment[],
  courses: SearchableCourse[],
  limit = DEFAULT_SEARCH_LIMIT,
): SearchResult[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const courseById = new Map(courses.map((c) => [c.id, c]));
  const coursesThenAssignments: { result: SearchResult; isPrefixMatch: boolean }[] = [];

  for (const course of courses) {
    const name = course.name.toLowerCase();
    const code = course.code?.toLowerCase() ?? "";
    if (!name.includes(needle) && !code.includes(needle)) continue;
    coursesThenAssignments.push({
      isPrefixMatch: name.startsWith(needle) || code.startsWith(needle),
      result: {
        kind: "course",
        id: course.id,
        title: course.name,
        subtitle: "Course",
        href: `/student/courses/${course.id}`,
      },
    });
  }

  for (const assignment of assignments) {
    const title = assignment.title.toLowerCase();
    if (!title.includes(needle)) continue;
    const courseName = courseById.get(assignment.courseId)?.name;
    coursesThenAssignments.push({
      isPrefixMatch: title.startsWith(needle),
      result: {
        kind: "assignment",
        id: assignment.id,
        title: assignment.title,
        subtitle: courseName ? `Assignment · ${courseName}` : "Assignment",
        href: `/student/assignments?course=${assignment.courseId}&assignment=${assignment.id}`,
      },
    });
  }

  const prefixMatches = coursesThenAssignments.filter((c) => c.isPrefixMatch);
  const containsMatches = coursesThenAssignments.filter((c) => !c.isPrefixMatch);
  return [...prefixMatches, ...containsMatches].slice(0, limit).map((c) => c.result);
}
