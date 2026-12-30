"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/actionResult";
import {
  addCategory,
  addEntry,
  categoryDeleteImpact,
  deleteCategory,
  deleteEntry,
  updateCategory,
  updateEntry,
} from "@/lib/student/grades/store";
import {
  parseCategoryInput,
  parseEntryInput,
  type CategoryInput,
  type EntryInput,
} from "@/lib/student/grades/validation";
import { isId } from "@/lib/ids";
import { requireUserId } from "@/lib/session";

const NOT_FOUND: ActionResult = { ok: false, error: "That course or item no longer exists." };

function revalidateGrades() {
  revalidatePath("/student/courses", "layout");
  revalidatePath("/student");
}

function result(changed: boolean): ActionResult {
  if (!changed) return NOT_FOUND;
  revalidateGrades();
  return { ok: true };
}

export async function addGradeCategory(
  courseId: string,
  input: CategoryInput,
): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(courseId)) return NOT_FOUND;
  const parsed = parseCategoryInput(input);
  if (!parsed.ok) return parsed;
  return result((await addCategory(userId, courseId, parsed.value)) !== null);
}

export async function updateGradeCategory(
  categoryId: string,
  input: CategoryInput,
): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(categoryId)) return NOT_FOUND;
  const parsed = parseCategoryInput(input);
  if (!parsed.ok) return parsed;
  return result(await updateCategory(userId, categoryId, parsed.value));
}

export async function getGradeCategoryDeleteImpact(
  categoryId: string,
): Promise<{ entries: number } | null> {
  const userId = await requireUserId();
  if (!isId(categoryId)) return null;
  return categoryDeleteImpact(userId, categoryId);
}

export async function deleteGradeCategory(categoryId: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(categoryId)) return NOT_FOUND;
  return result(await deleteCategory(userId, categoryId));
}

export async function addGradeEntry(courseId: string, input: EntryInput): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(courseId)) return NOT_FOUND;
  const parsed = parseEntryInput(input);
  if (!parsed.ok) return parsed;
  return result(await addEntry(userId, courseId, parsed.value));
}

export async function updateGradeEntry(
  entryId: string,
  input: EntryInput,
): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(entryId)) return NOT_FOUND;
  const parsed = parseEntryInput(input);
  if (!parsed.ok) return parsed;
  return result(await updateEntry(userId, entryId, parsed.value));
}

export async function deleteGradeEntry(entryId: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(entryId)) return NOT_FOUND;
  return result(await deleteEntry(userId, entryId));
}
