"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/actionResult";
import { isId } from "@/lib/ids";
import {
  createLink as createLinkForUser,
  deleteLink as deleteLinkForUser,
  type LinkInput,
} from "@/lib/student/links/store";
import { requireUserId } from "@/lib/session";

// Another account's Link gets the same answer as one that was never there.
const NOT_FOUND: ActionResult = { ok: false, error: "That link no longer exists." };

export async function createLink(input: LinkInput) {
  await createLinkForUser(await requireUserId(), input);
  revalidatePath("/student/links");
}

export async function deleteLink(id: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!isId(id)) return NOT_FOUND;
  if (!(await deleteLinkForUser(userId, id))) return NOT_FOUND;

  revalidatePath("/student/links");
  return { ok: true };
}
