"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/actionResult";
import { updateProfile } from "@/lib/profile/profile";
import type { ProfileInput } from "@/lib/profile/validation";
import { requireUserId } from "@/lib/session";

export async function saveProfile(input: ProfileInput): Promise<ActionResult> {
  const userId = await requireUserId();
  const result = await updateProfile(userId, input);
  if (result.ok) {
    revalidatePath("/", "layout");
  }
  return result;
}
