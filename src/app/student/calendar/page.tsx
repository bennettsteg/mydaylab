import { prisma } from "@/lib/db";
import { getProfile } from "@/lib/profile/profile";
import { requireUserId } from "@/lib/session";
import { formatIsoInstant } from "@/lib/time";
import { CalendarMonth } from "@/components/student/calendar/CalendarMonth";

export default async function CalendarPage() {
  const userId = await requireUserId();

  const [profile, assignments] = await Promise.all([
    getProfile(userId),
    prisma.assignment.findMany({
      where: { userId },
      include: { course: { select: { name: true } } },
      orderBy: { dueAt: "asc" },
    }),
  ]);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <CalendarMonth
        timeZone={profile.timezone}
        assignments={assignments.map((a) => ({
          id: a.id,
          title: a.title,
          dueAt: formatIsoInstant(a.dueAt),
          courseName: a.course.name,
        }))}
      />
    </div>
  );
}
