import webpush from "web-push";

import { prisma } from "@/lib/db";
import { isId } from "@/lib/ids";

import type { PushPayload } from "./payload";
import { readVapidConfig } from "./vapid";

export type PushTransport = (
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  body: string,
) => Promise<void>;

export interface SendResult {
  sent: number;
  removed: number;
  failed: number;
  error?: string;
}

export interface PushSenderDeps {
  transport?: PushTransport;
  env?: Record<string, string | undefined>;
}

export interface PushServiceError extends Error {
  statusCode: number;
}

export interface PushSender {
  sendPushToUser: (userId: string, payload: PushPayload) => Promise<SendResult>;
  sendPushToDevice: (userId: string, endpoint: string, payload: PushPayload) => Promise<SendResult>;
}

const SAME_DAY_TTL_SECONDS = 12 * 60 * 60;

export function isPushServiceError(error: unknown): error is PushServiceError {
  return (
    error instanceof Error && typeof (error as { statusCode?: unknown }).statusCode === "number"
  );
}

const subscriptionIsGone = (error: unknown) =>
  isPushServiceError(error) && (error.statusCode === 404 || error.statusCode === 410);

const failureStatus = (error: unknown) => (isPushServiceError(error) ? error.statusCode : "none");

type StoredSubscription = { id: string; endpoint: string; p256dh: string; auth: string };

async function removeGoneSubscription(userId: string, subscriptionId: string): Promise<void> {
  await prisma.pushSubscription.deleteMany({ where: { id: subscriptionId, userId } });
}

function webPushTransport(env: PushSenderDeps["env"]): PushTransport | { error: string } {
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

export function createPushSender(deps: PushSenderDeps = {}): PushSender {
  async function deliver(
    userId: string,
    subscriptions: StoredSubscription[],
    payload: PushPayload,
  ): Promise<SendResult> {
    const result: SendResult = { sent: 0, removed: 0, failed: 0 };
    if (subscriptions.length === 0) return result;

    const transport = deps.transport ?? webPushTransport(deps.env);
    if (typeof transport !== "function") return { ...result, error: transport.error };

    const body = JSON.stringify(payload);
    for (const subscription of subscriptions) {
      try {
        await transport(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          body,
        );
        result.sent += 1;
      } catch (error) {
        if (subscriptionIsGone(error)) {
          await removeGoneSubscription(userId, subscription.id);
          result.removed += 1;
        } else {
          result.failed += 1;
          // Log the status only: the error text can echo the subscription endpoint.
          console.error(
            `[push] delivery failed for subscription ${subscription.id} (status ${failureStatus(error)})`,
          );
        }
      }
    }
    return result;
  }

  return {
    async sendPushToUser(userId, payload) {
      const subscriptions = await prisma.pushSubscription.findMany({ where: { userId } });
      return deliver(userId, subscriptions, payload);
    },
    async sendPushToDevice(userId, endpoint, payload) {
      if (!isId(endpoint)) return deliver(userId, [], payload);
      const subscription = await prisma.pushSubscription.findFirst({ where: { userId, endpoint } });
      return deliver(userId, subscription ? [subscription] : [], payload);
    },
  };
}

const productionSender = createPushSender();

export const sendPushToUser = productionSender.sendPushToUser;
export const sendPushToDevice = productionSender.sendPushToDevice;
