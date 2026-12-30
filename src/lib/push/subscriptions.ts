import { prisma } from "@/lib/db";
import { isId } from "@/lib/ids";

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

async function claimEndpointForUser(
  userId: string,
  endpoint: string,
  keys: PushSubscriptionInput["keys"],
): Promise<boolean> {
  await prisma.pushSubscription.createMany({
    data: [{ userId, endpoint, ...keys }],
    skipDuplicates: true,
  });
  const { count } = await prisma.pushSubscription.updateMany({
    where: { userId, endpoint },
    data: keys,
  });
  return count > 0;
}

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

  return (await claimEndpointForUser(userId, endpoint, { p256dh, auth }))
    ? { ok: true }
    : { ok: false, error: HELD_BY_ANOTHER, heldByAnotherAccount: true };
}

export async function removeSubscription(userId: string, endpoint: string): Promise<void> {
  if (!isId(endpoint)) return;
  await prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
}

export async function listSubscriptions(userId: string) {
  return prisma.pushSubscription.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
}
