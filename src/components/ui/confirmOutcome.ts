import type { ActionResult } from "@/lib/actionResult";

export const CONFIRM_FAILED: ActionResult = { ok: false, error: "Something went wrong. Try again." };

export async function settleConfirm(onConfirm: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await onConfirm();
  } catch {
    return CONFIRM_FAILED;
  }
}
