"use server";

import type { ActionResult } from "@/lib/actionResult";
import { courseDropImpact, dropCourse, type CourseDropImpact } from "@/lib/student/courses/drop";
import { revalidateCourseViews } from "@/lib/student/courses/revalidate";
import {
  COURSE_NOT_FOUND,
  createCourse as createCourseRow,
  updateCourse as updateCourseRow,
} from "@/lib/student/courses/store";
import type { CourseInput } from "@/lib/student/courses/validation";
import { isId } from "@/lib/ids";
import { requireUserId } from "@/lib/session";

export async function createCourse(input: CourseInput): Promise<ActionResult> {
  const result = await createCourseRow(await requireUserId(), input);
  if (result.ok) revalidateCourseViews();
  return result;
}

export async function updateCourse(id: string, input: CourseInput): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(id)) return COURSE_NOT_FOUND;
  const result = await updateCourseRow(userId, id, input);
  if (result.ok) revalidateCourseViews();
  return result;
}

/** What dropping this Course would also delete, for the drop confirmation. */
export async function getCourseDropImpact(id: string): Promise<CourseDropImpact | null> {
  const userId = await requireUserId();
  if (!isId(id)) return null;
  return courseDropImpact(userId, id);
}

/** Drops a Course; its Assignments, Grade Categories and Grade Entries are deleted with it. */
export async function deleteCourse(id: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(id) || !(await dropCourse(userId, id))) return COURSE_NOT_FOUND;
  revalidateCourseViews();
  return { ok: true };
}
