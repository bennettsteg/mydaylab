import webpush from "web-push";

import { prisma } from "@/lib/db";

import type { PushPayload } from "./payload";
import { readVapidConfig } from "./vapid";

export type PushSender = (
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  body: string,
) => Promise<void>;

export interface SendResult {
  sent: number;
  removed: number;
  failed: number;
  error?: string;
}

export interface SendOptions {
  endpoint?: string;
  sender?: PushSender;
  env?: Record<string, string | undefined>;
}

const SAME_DAY_TTL_SECONDS = 12 * 60 * 60;

interface PushServiceError {
  statusCode?: unknown;
}

const pushServiceStatus = (error: unknown) => (error as PushServiceError | null)?.statusCode;

const subscriptionIsGone = (status: unknown) => status === 404 || status === 410;

async function removeGoneSubscription(userId: string, subscriptionId: string): Promise<void> {
  await prisma.pushSubscription.deleteMany({ where: { id: subscriptionId, userId } });
}

function createWebPushSender(env: SendOptions["env"]): PushSender | { error: string } {
  const vapid = readVapidConfig(env);
  if (!vapid.ok) return { error: vapid.error };
  const vapidDetails = {
    subject: vapid.subject,
    publicKey: vapid.publicKey,
    privateKey: vapid.privateKey,
  };
  return async (subscription, body) => {
    await webpush.sendNotification(subscription, body, {
      vapidDetails,
      TTL: SAME_DAY_TTL_SECONDS,
    });
  };
}

export async function sendPushToUser(
  userId: string,
  payload: PushPayload,
  options: SendOptions = {},
): Promise<SendResult> {
  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId, ...(options.endpoint ? { endpoint: options.endpoint } : {}) },
  });
  const result: SendResult = { sent: 0, removed: 0, failed: 0 };
  if (subscriptions.length === 0) return result;

  const sender = options.sender ?? createWebPushSender(options.env);
  if (typeof sender !== "function") return { ...result, error: sender.error };

  const body = JSON.stringify(payload);
  for (const subscription of subscriptions) {
    try {
      await sender(
        {
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        },
        body,
      );
      result.sent += 1;
    } catch (error) {
      const status = pushServiceStatus(error);
      if (subscriptionIsGone(status)) {
        await removeGoneSubscription(userId, subscription.id);
        result.removed += 1;
      } else {
        result.failed += 1;
        // Log the status only: the error text can echo the subscription endpoint.
        console.error(`[push] delivery failed for subscription ${subscription.id} (status ${status ?? "none"})`);
      }
    }
  }
  return result;
}
