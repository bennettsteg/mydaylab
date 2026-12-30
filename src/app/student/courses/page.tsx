import { prisma } from "@/lib/db";
import { earliestDueByCourse } from "@/lib/student/courses/nextDue";
import { currentGradesByCourse } from "@/lib/student/grades/store";
import { getProfile } from "@/lib/profile/profile";
import { requireUserId } from "@/lib/session";
import { formatDueDay, parseTimeOfDay } from "@/lib/time";
import { CoursesView } from "@/components/student/courses/CoursesView";
import type { CourseCardDTO } from "@/components/student/courses/types";

export default async function CoursesPage() {
  const userId = await requireUserId();

  const [profile, grades, nextDue] = await Promise.all([
    getProfile(userId),
    currentGradesByCourse(userId),
    earliestDueByCourse(userId),
  ]);
  const courses = await prisma.course.findMany({
    where: { userId },
    orderBy: { name: "asc" },
    include: {
      _count: { select: { assignments: true } },
    },
  });

  const cards: CourseCardDTO[] = courses.map((course) => ({
    id: course.id,
    name: course.name,
    code: course.code,
    instructor: course.instructor,
    location: course.location,
    daysOfWeek: course.daysOfWeek,
    startTime: parseTimeOfDay(course.startTime),
    endTime: parseTimeOfDay(course.endTime),
    color: course.color,
    openAssignments: course._count.assignments,
    nextDueLabel: nextDue.has(course.id) ? formatDueDay(nextDue.get(course.id)!, profile.timezone) : null,
    currentGradePercent: grades[course.id] ?? null,
  }));

  return <CoursesView courses={cards} />;
}
