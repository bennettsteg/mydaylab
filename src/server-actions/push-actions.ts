"use server";

import { revalidatePath } from "next/cache";

import { isId } from "@/lib/ids";
import { buildTestPayload } from "@/lib/push/payload";
import { sendPushToDevice } from "@/lib/push/send";
import {
  registerSubscription,
  removeSubscription,
  type PushSubscriptionInput,
  type RegisterResult,
} from "@/lib/push/subscriptions";
import { describeTestPushResult } from "@/lib/push/deviceSupport";
import { requireUserId } from "@/lib/session";

const SETTINGS_PATHS = ["/settings", "/student/settings", "/fitness/settings"];

function revalidateSettings() {
  for (const path of SETTINGS_PATHS) revalidatePath(path);
}

export async function enableDevicePush(subscription: PushSubscriptionInput): Promise<RegisterResult> {
  const userId = await requireUserId();
  const result = await registerSubscription(userId, subscription);
  if (result.ok) revalidateSettings();
  return result;
}

export async function disableDevicePush(endpoint: string): Promise<void> {
  const userId = await requireUserId();
  if (isId(endpoint)) await removeSubscription(userId, endpoint);
  revalidateSettings();
}

export async function sendTestPush(endpoint: string): Promise<{ ok: boolean; text: string }> {
  const userId = await requireUserId();
  const result = isId(endpoint)
    ? await sendPushToDevice(userId, endpoint, buildTestPayload())
    : { sent: 0, removed: 0, failed: 0 };
  if (result.removed > 0) revalidateSettings();
  return describeTestPushResult(result);
}
