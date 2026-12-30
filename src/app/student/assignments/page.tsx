import { prisma } from "@/lib/db";
import { getProfile } from "@/lib/profile/profile";
import { DEFAULT_TIMEZONE } from "@/lib/profile/validation";
import { requireUserId } from "@/lib/session";
import { formatIsoInstant } from "@/lib/time";

import { AssignmentsView } from "./AssignmentsView";

export default async function AssignmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const userId = await requireUserId();
  const { course, assignment: openAssignment } = await searchParams;

  const [profile, courses, assignments] = await Promise.all([
    getProfile(userId),
    prisma.course.findMany({ where: { userId }, orderBy: { name: "asc" } }),
    prisma.assignment.findMany({ where: { userId }, orderBy: { dueAt: "asc" } }),
  ]);

  return (
    <AssignmentsView
      timeZone={profile.timezone}
      showTimeZoneHint={profile.timezone === DEFAULT_TIMEZONE}
      courses={courses.map((c) => ({ id: c.id, name: c.name, color: c.color }))}
      courseFilter={knownCourseFilter(course, courses)}
      openAssignmentId={typeof openAssignment === "string" ? openAssignment : null}
      assignments={assignments.map((a) => ({
        id: a.id,
        title: a.title,
        notes: a.notes,
        courseId: a.courseId,
        dueAt: formatIsoInstant(a.dueAt),
      }))}
    />
  );
}

function knownCourseFilter(
  course: string | string[] | undefined,
  courses: { id: string }[],
): string | null {
  return typeof course === "string" && courses.some((c) => c.id === course) ? course : null;
}
