"use server";

import { revalidatePath } from "next/cache";

import {
  completeAssignment as completeAssignmentForUser,
  createAssignment as createAssignmentForUser,
  updateAssignment as updateAssignmentForUser,
  type AssignmentInput,
} from "@/lib/assignments/mutations";
import { isId } from "@/lib/ids";
import { requireUserId } from "@/lib/session";

export type AssignmentActionResult = { ok: true } | { ok: false; error: string };

// Another account's Assignment gets the same answer as one that was never there.
const NOT_FOUND: AssignmentActionResult = {
  ok: false,
  error: "That assignment no longer exists.",
};

function revalidateAssignmentPages() {
  revalidatePath("/");
  revalidatePath("/assignments");
  revalidatePath("/calendar");
  revalidatePath("/courses");
}

function result(changed: boolean): AssignmentActionResult {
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
): Promise<AssignmentActionResult> {
  const userId = await requireUserId();
  if (!isId(id)) return NOT_FOUND;
  return result(await updateAssignmentForUser(userId, id, input));
}

/** Complete: the Assignment is permanently deleted. Callers must confirm first. */
export async function completeAssignment(id: string): Promise<AssignmentActionResult> {
  const userId = await requireUserId();
  if (!isId(id)) return NOT_FOUND;
  return result(await completeAssignmentForUser(userId, id));
}
