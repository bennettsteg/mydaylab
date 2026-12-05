import { describe, expect, it } from "vitest";

import { enableThisDevice, type BrowserPushManager } from "./enableThisDevice";
import type { PushSubscriptionInput, RegisterResult } from "./subscriptions";

const OPTIONS = { userVisibleOnly: true };

const HELD: RegisterResult = { ok: false, error: "held", heldByAnotherAccount: true };

/**
 * A browser's push manager: one subscription at a time, handed back by subscribe() until it is
 * unsubscribed, after which the next one has a new endpoint.
 */
function fakeBrowser() {
  let made = 0;
  let current: { endpoint: string } | null = null;
  const manager: BrowserPushManager = {
    async subscribe() {
      if (!current) {
        const endpoint = `https://push.example.com/${++made}`;
        current = { endpoint };
      }
      const { endpoint } = current;
      return {
        endpoint,
        toJSON: () => ({ endpoint, keys: { p256dh: "p", auth: "a" } }),
        unsubscribe: async () => {
          current = null;
          return true;
        },
      };
    },
    async getSubscription() {
      return current ? manager.subscribe(OPTIONS) : null;
    },
  };
  return manager;
}

/** A server that answers with `results` in turn (then ok) and records what it was sent. */
function fakeServer(...results: RegisterResult[]) {
  const received: PushSubscriptionInput[] = [];
  const register = async (input: PushSubscriptionInput): Promise<RegisterResult> => {
    received.push(input);
    return results.shift() ?? { ok: true };
  };
  return { register, received };
}

const endpoint = (n: number) => `https://push.example.com/${n}`;

describe("enableThisDevice", () => {
  it("registers the browser's subscription", async () => {
    const { register, received } = fakeServer();

    expect(await enableThisDevice(fakeBrowser(), OPTIONS, register)).toEqual({ ok: true });

    expect(received).toEqual([{ endpoint: endpoint(1), keys: { p256dh: "p", auth: "a" } }]);
  });

  it("replaces a subscription another account holds with a new one, and registers that", async () => {
    const browser = fakeBrowser();
    const { register, received } = fakeServer(HELD);

    expect(await enableThisDevice(browser, OPTIONS, register)).toEqual({ ok: true });

    expect(received.map((s) => s.endpoint)).toEqual([endpoint(1), endpoint(2)]);
    expect((await browser.getSubscription())?.endpoint).toBe(endpoint(2));
  });

  it("gives up after one replacement and passes on the server's answer", async () => {
    const { register, received } = fakeServer(HELD, HELD, HELD);

    expect(await enableThisDevice(fakeBrowser(), OPTIONS, register)).toEqual(HELD);

    expect(received).toHaveLength(2);
  });

  it("keeps the subscription when registration fails for any other reason", async () => {
    const browser = fakeBrowser();
    const invalid: RegisterResult = { ok: false, error: "invalid" };
    const { register, received } = fakeServer(invalid);

    expect(await enableThisDevice(browser, OPTIONS, register)).toEqual(invalid);

    expect(received).toHaveLength(1);
    expect((await browser.getSubscription())?.endpoint).toBe(endpoint(1));
  });

  it("replaces a subscription made with a different server key", async () => {
    const browser = fakeBrowser();
    await browser.subscribe(OPTIONS);
    const subscribe = browser.subscribe;
    let refused = false;
    browser.subscribe = async (options) => {
      if (!refused) {
        refused = true;
        throw Object.assign(new Error("different key"), { name: "InvalidStateError" });
      }
      return subscribe(options);
    };
    const { register, received } = fakeServer();

    expect(await enableThisDevice(browser, OPTIONS, register)).toEqual({ ok: true });

    expect(received.map((s) => s.endpoint)).toEqual([endpoint(2)]);
  });
});
