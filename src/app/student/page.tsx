import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { visibleAssignments } from "@/lib/student/assignments/list";
import { assignmentStatus } from "@/lib/student/assignments/status";
import { formatHeaderDate, greeting } from "@/lib/student/dashboard/greeting";
import { summaryStats, weekStrip } from "@/lib/student/dashboard/summary";
import { currentGradesByCourse } from "@/lib/student/grades/store";
import { getProfile } from "@/lib/profile/profile";
import { DEFAULT_TIMEZONE } from "@/lib/profile/validation";
import { formatDueDay } from "@/lib/time";
import { AddAssignmentButton } from "@/components/student/dashboard/AddAssignmentButton";
import { CoursesGrid } from "@/components/student/dashboard/CoursesGrid";
import { HeaderSearch } from "@/components/student/dashboard/HeaderSearch";
import { NextDuePanel } from "@/components/student/dashboard/NextDuePanel";
import { StatCards } from "@/components/student/dashboard/StatCards";
import { ThisWeekStrip } from "@/components/student/dashboard/ThisWeekStrip";

const NEXT_DUE_LIMIT = 5;

// Rendered on the server using the saved profile timezone (not the browser's), so "today",
// "this week" and the greeting follow the student's chosen timezone.
export default async function DashboardPage() {
  const userId = await requireUserId();
  const now = new Date();

  // The grades are read after this batch, not inside it: the local dev database (Prisma's
  // PGlite server) drops connections beyond about three concurrent queries.
  const [profile, courses, assignments] = await Promise.all([
    getProfile(userId),
    prisma.course.findMany({ where: { userId }, orderBy: { name: "asc" } }),
    prisma.assignment.findMany({
      where: { userId },
      select: { id: true, title: true, courseId: true, dueAt: true },
    }),
  ]);
  const grades = await currentGradesByCourse(userId);

  const timeZone = profile.timezone;
  const stats = summaryStats(assignments, now, timeZone);
  const courseById = new Map(courses.map((c) => [c.id, c]));
  const nextDue = visibleAssignments(assignments, null)
    .slice(0, NEXT_DUE_LIMIT)
    .map((a) => ({
      id: a.id,
      title: a.title,
      courseName: courseById.get(a.courseId)?.name ?? "—",
      dueLabel: formatDueDay(a.dueAt, timeZone),
      status: assignmentStatus(a.dueAt, now, timeZone),
    }));

  const courseOptions = courses.map((c) => ({ id: c.id, name: c.name, color: c.color }));

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold">{greeting(now, timeZone, profile.name)}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatHeaderDate(now, timeZone, profile.termLabel)}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <HeaderSearch
            assignments={assignments.map((a) => ({ id: a.id, title: a.title, courseId: a.courseId }))}
            courses={courses.map((c) => ({ id: c.id, name: c.name, code: c.code }))}
          />
          <AddAssignmentButton
            courses={courseOptions}
            timeZone={timeZone}
            showTimeZoneHint={timeZone === DEFAULT_TIMEZONE}
          />
        </div>
      </header>

      <StatCards
        dueThisWeek={stats.dueThisWeek}
        nextDueLabel={stats.nextDueAt ? formatDueDay(stats.nextDueAt, timeZone) : null}
        openCount={stats.openCount}
        courseCount={stats.courseCount}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <NextDuePanel items={nextDue} />
        <ThisWeekStrip days={weekStrip(assignments, now, timeZone)} />
      </div>

      <CoursesGrid
        courses={courses.map((c) => ({
          id: c.id,
          name: c.name,
          instructor: c.instructor,
          currentGrade: grades[c.id] ?? null,
        }))}
      />
    </div>
  );
}
