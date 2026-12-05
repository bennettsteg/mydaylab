"use server";

import { revalidatePath } from "next/cache";

import { isId } from "@/lib/ids";
import { buildTestPayload } from "@/lib/push/payload";
import { sendPushToUser } from "@/lib/push/send";
import {
  registerSubscription,
  removeSubscription,
  type PushSubscriptionInput,
  type RegisterResult,
} from "@/lib/push/subscriptions";
import { describeTestPushResult } from "@/lib/push/deviceSupport";
import { requireUserId } from "@/lib/session";

/** Stores this device's push subscription ("Enable reminders on this device"). */
export async function enableDevicePush(subscription: PushSubscriptionInput): Promise<RegisterResult> {
  const userId = await requireUserId();
  const result = await registerSubscription(userId, subscription);
  if (result.ok) revalidatePath("/settings");
  return result;
}

/** Forgets this device (turning reminders off on it). Other devices keep theirs. */
export async function disableDevicePush(endpoint: string): Promise<void> {
  const userId = await requireUserId();
  await removeSubscription(userId, endpoint);
  revalidatePath("/settings");
}

/** Sends a test push to just this device and reports what happened in plain language. */
export async function sendTestPush(endpoint: string): Promise<{ ok: boolean; text: string }> {
  const userId = await requireUserId();
  // Checked here because sendPushToUser takes "no endpoint" to mean every device.
  if (!isId(endpoint)) return describeTestPushResult({ sent: 0, removed: 0, failed: 0 });
  const result = await sendPushToUser(userId, buildTestPayload(), { endpoint });
  // A gone subscription was deleted by the send, so refresh the device count.
  if (result.removed > 0) revalidatePath("/settings");
  return describeTestPushResult(result);
}
