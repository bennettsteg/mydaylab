import type { PushSubscriptionInput, RegisterResult } from "./subscriptions";

interface BrowserSubscription {
  endpoint: string;
  toJSON(): { endpoint?: string; keys?: Record<string, string> };
  unsubscribe(): Promise<boolean>;
}

export interface BrowserPushManager {
  subscribe(options: PushSubscriptionOptionsInit): Promise<BrowserSubscription>;
  getSubscription(): Promise<BrowserSubscription | null>;
}

async function subscribe(
  pushManager: BrowserPushManager,
  options: PushSubscriptionOptionsInit,
): Promise<BrowserSubscription> {
  try {
    return await pushManager.subscribe(options);
  } catch (error) {
    // A subscription made with a different VAPID key blocks a new one: replace it.
    if (!(error instanceof Error && error.name === "InvalidStateError")) throw error;
    await (await pushManager.getSubscription())?.unsubscribe();
    return pushManager.subscribe(options);
  }
}

function toInput(subscription: BrowserSubscription): PushSubscriptionInput {
  const json = subscription.toJSON();
  return {
    endpoint: json.endpoint ?? subscription.endpoint,
    keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
  };
}

/**
 * A browser has one subscription per site, so after a different account enabled Reminders here
 * the server refuses it.
 */
export async function enableThisDevice(
  pushManager: BrowserPushManager,
  options: PushSubscriptionOptionsInit,
  register: (input: PushSubscriptionInput) => Promise<RegisterResult>,
): Promise<RegisterResult> {
  const subscription = await subscribe(pushManager, options);
  const result = await register(toInput(subscription));
  if (result.ok || !result.heldByAnotherAccount) return result;

  await subscription.unsubscribe();
  return register(toInput(await subscribe(pushManager, options)));
}
