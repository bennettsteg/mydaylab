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

// Settings is one shared page mounted in each shell (the Hub's and every Sub-app's), so a change
// to the device count has to refresh every mount.
const SETTINGS_PATHS = ["/settings", "/student/settings", "/fitness/settings"];

function revalidateSettings() {
  for (const path of SETTINGS_PATHS) revalidatePath(path);
}

/** Stores this device's push subscription ("Enable reminders on this device"). */
export async function enableDevicePush(subscription: PushSubscriptionInput): Promise<RegisterResult> {
  const userId = await requireUserId();
  const result = await registerSubscription(userId, subscription);
  if (result.ok) revalidateSettings();
  return result;
}

/** Forgets this device (turning reminders off on it). Other devices keep theirs. */
export async function disableDevicePush(endpoint: string): Promise<void> {
  const userId = await requireUserId();
  await removeSubscription(userId, endpoint);
  revalidateSettings();
}

/** Sends a test push to just this device and reports what happened in plain language. */
export async function sendTestPush(endpoint: string): Promise<{ ok: boolean; text: string }> {
  const userId = await requireUserId();
  // Checked here because sendPushToUser takes "no endpoint" to mean every device.
  if (!isId(endpoint)) return describeTestPushResult({ sent: 0, removed: 0, failed: 0 });
  const result = await sendPushToUser(userId, buildTestPayload(), { endpoint });
  // A gone subscription was deleted by the send, so refresh the device count.
  if (result.removed > 0) revalidateSettings();
  return describeTestPushResult(result);
}
