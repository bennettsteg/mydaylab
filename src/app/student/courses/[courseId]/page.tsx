import { notFound } from "next/navigation";

import { courseGrades } from "@/lib/student/grades/store";
import { requireUserId } from "@/lib/session";
import { CourseGradesView } from "@/components/student/grades/CourseGradesView";

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const userId = await requireUserId();
  const { courseId } = await params;

  const grades = await courseGrades(userId, courseId);
  if (!grades) notFound();

  return (
    <CourseGradesView
      course={{
        ...grades.course,
        categories: grades.categories.map((category) => ({
          ...category,
          entries: category.entries.map((entry) => ({
            ...entry,
            date: entry.date?.toISOString().slice(0, 10) ?? null,
          })),
        })),
      }}
    />
  );
}
