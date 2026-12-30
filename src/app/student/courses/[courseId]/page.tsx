import { notFound } from "next/navigation";

import { isId } from "@/lib/ids";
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

  if (!isId(courseId)) notFound();

  const grades = await courseGrades(userId, courseId);
  if (!grades) notFound();

  return (
    <CourseGradesView
      course={{
        ...grades.course,
        categories: grades.categories,
      }}
    />
  );
}
