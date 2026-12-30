import { prisma } from "@/lib/db";

export async function earliestDueByCourse(userId: string): Promise<Map<string, Date>> {
  const rows = await prisma.assignment.groupBy({
    by: ["courseId"],
    where: { userId },
    _min: { dueAt: true },
  });
  const due = new Map<string, Date>();
  for (const row of rows) {
    if (row._min.dueAt) due.set(row.courseId, row._min.dueAt);
  }
  return due;
}
