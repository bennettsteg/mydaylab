import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { buildMorningReminderPayload as buildReminderPayload } from "./payload";
import { createPushSender, type PushServiceError, type PushTransport } from "./send";
import { listSubscriptions, registerSubscription } from "./subscriptions";

const RUN = `${process.pid}-${Date.now()}`;
const USER_ID = `push-send-test-${RUN}`;
const OTHER_USER_ID = `push-send-test-other-${RUN}`;

const device = (name: string) => ({
  endpoint: `https://push.example.com/${name}-${RUN}`,
  keys: { p256dh: `${name}-p256dh`, auth: `${name}-auth` },
});
const phone = device("phone");
const laptop = device("laptop");
const old = device("old");

class FakePushServiceError extends Error implements PushServiceError {
  constructor(readonly statusCode: number) {
    super(`push service said ${statusCode}`);
  }
}

function fakePushService(failures: Record<string, number> = {}) {
  const delivered: { endpoint: string; body: string }[] = [];
  const transport: PushTransport = async (subscription, body) => {
    const status = failures[subscription.endpoint];
    if (status) throw new FakePushServiceError(status);
    delivered.push({ endpoint: subscription.endpoint, body });
  };
  return { sender: createPushSender({ transport }), delivered };
}

const endpointsOf = async () => (await listSubscriptions(USER_ID)).map((s) => s.endpoint).sort();

beforeAll(async () => {
  await prisma.user.create({ data: { id: USER_ID } });
  await prisma.user.create({ data: { id: OTHER_USER_ID } });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.$disconnect();
});

async function resetDevices(...devices: ReturnType<typeof device>[]) {
  await prisma.pushSubscription.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
  for (const d of devices) await registerSubscription(USER_ID, d);
}

describe("sendPushToUser", () => {
  it("sends the payload to every device of that user and no one else's", async () => {
    await resetDevices(phone, laptop);
    await registerSubscription(OTHER_USER_ID, device("strangers"));
    const { sender, delivered } = fakePushService();

    const result = await sender.sendPushToUser(USER_ID, buildReminderPayload(2));

    expect(result).toEqual({ sent: 2, removed: 0, failed: 0 });
    expect(delivered.map((d) => d.endpoint).sort()).toEqual([laptop.endpoint, phone.endpoint].sort());
    for (const d of delivered) {
      expect(JSON.parse(d.body)).toEqual({
        title: "MyDayLab",
        body: "2 assignments due today",
        url: "/student/assignments",
      });
    }
  });

  it.each([404, 410])("deletes a subscription the push service reports gone (%i)", async (status) => {
    await resetDevices(phone, old);
    const { sender, delivered } = fakePushService({ [old.endpoint]: status });

    const result = await sender.sendPushToUser(USER_ID, buildReminderPayload(1));

    expect(result).toEqual({ sent: 1, removed: 1, failed: 0 });
    expect(delivered.map((d) => d.endpoint)).toEqual([phone.endpoint]);
    expect(await endpointsOf()).toEqual([phone.endpoint]);
  });

  it("keeps a subscription after a transient failure, counts it, and still reaches the other devices", async () => {
    await resetDevices(phone, laptop);
    const { sender, delivered } = fakePushService({ [phone.endpoint]: 500 });

    const result = await sender.sendPushToUser(USER_ID, buildReminderPayload(1));

    expect(result).toEqual({ sent: 1, removed: 0, failed: 1 });
    expect(delivered.map((d) => d.endpoint)).toEqual([laptop.endpoint]);
    expect(await endpointsOf()).toEqual([laptop.endpoint, phone.endpoint].sort());
  });

  it("does nothing for a user with no registered devices", async () => {
    await resetDevices();
    const { sender, delivered } = fakePushService();

    expect(await sender.sendPushToUser(USER_ID, buildReminderPayload(1))).toEqual({
      sent: 0,
      removed: 0,
      failed: 0,
    });
    expect(delivered).toEqual([]);
  });

  it("reports when push isn't configured on the server and sends nothing", async () => {
    await resetDevices(phone);

    const result = await createPushSender({
      env: { AUTH_URL: "http://localhost:3000" },
    }).sendPushToUser(USER_ID, buildReminderPayload(1));

    expect(result).toMatchObject({ sent: 0, removed: 0, failed: 0 });
    expect(result.error).toMatch(/VAPID/);
    expect(await endpointsOf()).toEqual([phone.endpoint]);
  });
});

describe("sendPushToDevice", () => {
  it("sends to the one named device and no other of that user's", async () => {
    await resetDevices(phone, laptop);
    const { sender, delivered } = fakePushService();

    const result = await sender.sendPushToDevice(USER_ID, laptop.endpoint, buildReminderPayload(1));

    expect(result).toEqual({ sent: 1, removed: 0, failed: 0 });
    expect(delivered.map((d) => d.endpoint)).toEqual([laptop.endpoint]);
  });

  it("deletes the device when the push service reports it gone", async () => {
    await resetDevices(phone, old);
    const { sender } = fakePushService({ [old.endpoint]: 410 });

    const result = await sender.sendPushToDevice(USER_ID, old.endpoint, buildReminderPayload(1));

    expect(result).toEqual({ sent: 0, removed: 1, failed: 0 });
    expect(await endpointsOf()).toEqual([phone.endpoint]);
  });

  it("sends nothing for an endpoint this user hasn't registered, even another user's", async () => {
    await resetDevices(phone, laptop);
    await registerSubscription(OTHER_USER_ID, device("strangers"));
    const { sender, delivered } = fakePushService();

    for (const endpoint of [device("strangers").endpoint, device("unknown").endpoint]) {
      expect(await sender.sendPushToDevice(USER_ID, endpoint, buildReminderPayload(1))).toEqual({
        sent: 0,
        removed: 0,
        failed: 0,
      });
    }
    expect(delivered).toEqual([]);
  });

  it("never widens to every device on a missing or malformed endpoint", async () => {
    await resetDevices(phone, laptop);
    const { sender, delivered } = fakePushService();

    for (const endpoint of [undefined, "", { not: "" }, { contains: "" }, null]) {
      const result = await sender.sendPushToDevice(
        USER_ID,
        endpoint as unknown as string,
        buildReminderPayload(1),
      );
      expect(result).toEqual({ sent: 0, removed: 0, failed: 0 });
    }
    expect(delivered).toEqual([]);
  });
});
