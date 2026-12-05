import { prisma } from "@/lib/db";
import { isId } from "@/lib/ids";

/** The JSON shape of a browser `PushSubscription` (`subscription.toJSON()`). */
export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export type RegisterResult =
  | { ok: true }
  | { ok: false; error: string; heldByAnotherAccount?: true };

const INVALID = "This device didn't give a valid push subscription.";
const HELD_BY_ANOTHER =
  "This browser already gets another account's reminders. Turn them off from that account, then try again.";

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Stores this device's subscription for the user (one row per device). Registering the same
 * endpoint again updates its keys, so pressing Enable twice never creates duplicates.
 *
 * An endpoint another account holds is refused and its row left alone, whatever keys come with
 * it. The same browser under a different login gets there; enableThisDevice() then replaces the
 * browser's subscription with a new one.
 */
export async function registerSubscription(
  userId: string,
  input: PushSubscriptionInput,
): Promise<RegisterResult> {
  const endpoint = input?.endpoint;
  const p256dh = input?.keys?.p256dh;
  const auth = input?.keys?.auth;
  if (
    !isNonEmptyString(endpoint) ||
    !isHttpsUrl(endpoint) ||
    !isNonEmptyString(p256dh) ||
    !isNonEmptyString(auth)
  ) {
    return { ok: false, error: INVALID };
  }

  // Not an upsert: that is keyed by the endpoint alone and would update another account's row.
  // Insert unless the endpoint exists, then update only a row that is this user's.
  await prisma.pushSubscription.createMany({
    data: [{ userId, endpoint, p256dh, auth }],
    skipDuplicates: true,
  });
  const { count } = await prisma.pushSubscription.updateMany({
    where: { userId, endpoint },
    data: { p256dh, auth },
  });
  return count > 0
    ? { ok: true }
    : { ok: false, error: HELD_BY_ANOTHER, heldByAnotherAccount: true };
}

/** Removes one of the user's devices (turning Reminders off on that device). */
export async function removeSubscription(userId: string, endpoint: string): Promise<void> {
  // Like another account's endpoint, a value that isn't one removes nothing.
  if (!isId(endpoint)) return;
  await prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
}

export async function listSubscriptions(userId: string) {
  return prisma.pushSubscription.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
}
