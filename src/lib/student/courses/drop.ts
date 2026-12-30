import { prisma } from "@/lib/db";

export interface CourseDropImpact {
  assignments: number;
  gradeCategories: number;
  gradeEntries: number;
}

export async function courseDropImpact(
  userId: string,
  courseId: string,
): Promise<CourseDropImpact | null> {
  const course = await prisma.course.findFirst({
    where: { id: courseId, userId },
    select: {
      _count: { select: { assignments: true, gradeCategories: true, gradeEntries: true } },
    },
  });
  if (!course) return null;
  return {
    assignments: course._count.assignments,
    gradeCategories: course._count.gradeCategories,
    gradeEntries: course._count.gradeEntries,
  };
}

export async function dropCourse(userId: string, courseId: string): Promise<boolean> {
  const { count } = await prisma.course.deleteMany({ where: { id: courseId, userId } });
  return count > 0;
}
