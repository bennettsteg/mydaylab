"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/actionResult";
import {
  completeAssignment as completeAssignmentForUser,
  createAssignment as createAssignmentForUser,
  updateAssignment as updateAssignmentForUser,
  type AssignmentInput,
} from "@/lib/student/assignments/mutations";
import { isId } from "@/lib/ids";
import { requireUserId } from "@/lib/session";

// Another account's Assignment gets the same answer as one that was never there.
const NOT_FOUND: ActionResult = {
  ok: false,
  error: "That assignment no longer exists.",
};

function revalidateAssignmentPages() {
  revalidatePath("/student");
  revalidatePath("/student/assignments");
  revalidatePath("/student/calendar");
  revalidatePath("/student/courses");
}

function result(changed: boolean): ActionResult {
  if (!changed) return NOT_FOUND;
  revalidateAssignmentPages();
  return { ok: true };
}

export async function createAssignment(input: AssignmentInput) {
  await createAssignmentForUser(await requireUserId(), input);
  revalidateAssignmentPages();
}

export async function updateAssignment(
  id: string,
  input: AssignmentInput,
): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(id)) return NOT_FOUND;
  return result(await updateAssignmentForUser(userId, id, input));
}

/** Complete: the Assignment is permanently deleted. Callers must confirm first. */
export async function completeAssignment(id: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(id)) return NOT_FOUND;
  return result(await completeAssignmentForUser(userId, id));
}
