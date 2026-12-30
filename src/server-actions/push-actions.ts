"use server";

import { revalidatePath } from "next/cache";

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
  await removeSubscription(userId, endpoint);
  revalidateSettings();
}

export async function sendTestPush(endpoint: string): Promise<{ ok: boolean; text: string }> {
  const userId = await requireUserId();
  const result = await sendPushToDevice(userId, endpoint, buildTestPayload());
  if (result.removed > 0) revalidateSettings();
  return describeTestPushResult(result);
}
