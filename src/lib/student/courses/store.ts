import type { ActionResult } from "@/lib/actionResult";
import { prisma } from "@/lib/db";
import type { Id } from "@/lib/ids";

import { parseCourseInput, type CourseInput, type ParsedCourse } from "./validation";

export const COURSE_NOT_FOUND: ActionResult = { ok: false, error: "That course no longer exists." };

function courseColumns({ schedule, ...rest }: ParsedCourse) {
  return {
    ...rest,
    daysOfWeek: schedule?.days ?? [],
    startTime: schedule?.start ?? "",
    endTime: schedule?.end ?? "",
  };
}

const COURSE_COLORS = ["#9e1b32", "#c9a15a", "#5b7c99", "#6b8f71", "#7c5295", "#4a8c8c"];

export async function createCourse(userId: string, input: CourseInput): Promise<ActionResult> {
  const parsed = parseCourseInput(input);
  if (!parsed.ok) return parsed;

  const count = await prisma.course.count({ where: { userId } });
  await prisma.course.create({
    data: { userId, ...courseColumns(parsed.value), color: COURSE_COLORS[count % COURSE_COLORS.length] },
  });
  return { ok: true };
}

export async function updateCourse(
  userId: string,
  courseId: Id,
  input: CourseInput,
): Promise<ActionResult> {
  const parsed = parseCourseInput(input);
  if (!parsed.ok) return parsed;

  const { count } = await prisma.course.updateMany({
    where: { id: courseId, userId },
    data: courseColumns(parsed.value),
  });
  return count > 0 ? { ok: true } : COURSE_NOT_FOUND;
}
