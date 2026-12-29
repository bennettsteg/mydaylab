import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { SettingsView } from "@/components/settings/SettingsView";
import { prisma } from "@/lib/db";
import { logout } from "@/server-actions/auth-actions";
import { disableDevicePush, enableDevicePush, sendTestPush } from "@/server-actions/push-actions";

import { enableThisDevice, type BrowserPushManager } from "./enableThisDevice";
import { buildTestPayload } from "./payload";
import { sendPushToUser } from "./send";

// Live-database tests that one account can't reach another's registered devices, through the
// server actions and the Settings page themselves. Two accounts, A (the owner of what is
// attacked) and B. Only the session is stood in for: session.integration.test.ts proves who
// requireUserId() answers with. The push service is the other thing faked.

const acting = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/session", () => ({ requireUserId: async () => acting.userId }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn(), handlers: {} }));
const pushService = vi.hoisted(() => ({ sendNotification: vi.fn() }));
vi.mock("web-push", () => ({ default: pushService }));

const RUN = `${process.pid}-${Date.now()}`;
const A = `push-isolation-a-${RUN}`;
const B = `push-isolation-b-${RUN}`;
const NOWHERE = `https://push.example.com/nowhere-${RUN}`;

const device = (name: string) => ({
  endpoint: `https://push.example.com/${name}-${RUN}`,
  keys: { p256dh: `${name}-p256dh`, auth: `${name}-auth` },
});
const aPhone = device("a-phone");
const aLaptop = device("a-laptop");
const bPhone = device("b-phone");

const actAs = (userId: string) => {
  acting.userId = userId;
};

const addDevice = (userId: string, { endpoint, keys }: ReturnType<typeof device>) =>
  prisma.pushSubscription.create({ data: { userId, endpoint, ...keys } });

/** Every device of an account, for "nothing changed". */
const everything = (userId: string) =>
  prisma.pushSubscription.findMany({ where: { userId }, orderBy: { endpoint: "asc" } });

const endpointsOf = async (userId: string) => (await everything(userId)).map((s) => s.endpoint);

/** The endpoints the push service was asked to deliver to. */
const pushedTo = () => pushService.sendNotification.mock.calls.map(([to]) => to.endpoint);

const NOT_REGISTERED = {
  ok: false,
  text: "This device isn't registered yet. Enable reminders on this device first.",
};
const HELD_BY_ANOTHER = {
  ok: false,
  heldByAnotherAccount: true,
  error:
    "This browser already gets another account's reminders. Turn them off from that account, then try again.",
};

beforeAll(() => {
  vi.stubEnv("VAPID_PUBLIC_KEY", "test-public-key");
  vi.stubEnv("VAPID_PRIVATE_KEY", "test-private-key");
  vi.stubEnv("VAPID_SUBJECT", "mailto:test@example.com");
});

beforeEach(async () => {
  pushService.sendNotification.mockReset();
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.user.createMany({ data: [{ id: A }, { id: B }] });
  await addDevice(A, aPhone);
  await addDevice(A, aLaptop);
  await addDevice(B, bPhone);
  actAs(B);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.$disconnect();
});

// Server action arguments are whatever the client sends, whatever their TypeScript types say.
const CRAFTED = [undefined, null, "", {}, { not: "" }];

describe("an endpoint that isn't a string", () => {
  beforeEach(() => actAs(A));

  it.each(CRAFTED)("%j turns off none of the caller's own devices", async (crafted) => {
    const before = await everything(A);

    await disableDevicePush(crafted as unknown as string);

    expect(await everything(A)).toEqual(before);
  });

  it.each(CRAFTED)("%j sends a test push to none of the caller's devices", async (crafted) => {
    expect(await sendTestPush(crafted as unknown as string)).toEqual(NOT_REGISTERED);

    expect(pushedTo()).toEqual([]);
  });
});

describe("another account's device, by endpoint", () => {
  it("can't be turned off, and answers as an unknown endpoint does", async () => {
    const before = await everything(A);

    expect(await disableDevicePush(aPhone.endpoint)).toBeUndefined();
    expect(await disableDevicePush(NOWHERE)).toBeUndefined();

    expect(await everything(A)).toEqual(before);
  });

  it("can't be pushed to, and answers as an unknown endpoint does", async () => {
    expect(await sendTestPush(aPhone.endpoint)).toEqual(NOT_REGISTERED);
    expect(await sendTestPush(NOWHERE)).toEqual(NOT_REGISTERED);

    expect(pushedTo()).toEqual([]);
  });

  it("is still the owner's to test and turn off", async () => {
    actAs(A);

    expect(await sendTestPush(aPhone.endpoint)).toMatchObject({ ok: true });
    expect(pushedTo()).toEqual([aPhone.endpoint]);

    await disableDevicePush(aPhone.endpoint);
    expect(await endpointsOf(A)).toEqual([aLaptop.endpoint]);
    expect(await endpointsOf(B)).toEqual([bPhone.endpoint]);
  });
});

describe("another account's id inside the input", () => {
  it("ignores a userId and a row id, so a device can't be planted on or over another account's", async () => {
    const before = await everything(A);
    const added = device("b-tablet");
    const smuggled = { ...added, userId: A, id: before[0].id };

    expect(await enableDevicePush(smuggled)).toEqual({ ok: true });

    expect(await everything(A)).toEqual(before);
    expect(await endpointsOf(B)).toContain(added.endpoint);
  });
});

// A page is an async function returning elements; everything it hands to the browser is in
// their props, so the serialised tree is what the account gets to see.
describe("what an account's Settings page shows", () => {
  it("lists and counts only its own devices, and no keys", async () => {
    const html = JSON.stringify(await SettingsView({ userId: acting.userId }));

    expect(html).toContain(bPhone.endpoint);
    expect(html).toContain("1 device is enabled.");
    expect(html).not.toContain(aPhone.endpoint);
    expect(html).not.toContain(aLaptop.endpoint);
    expect(html).not.toContain("p256dh");
    expect(html).not.toContain(bPhone.keys.auth);
  });
});

// One browser has one subscription per site, so a second account signing in on it is handed the
// endpoint and keys the first account registered.
describe("registering an endpoint another account holds", () => {
  it.each([
    ["the browser's own keys (same browser, different login)", aPhone.keys],
    ["other keys (only the endpoint is known)", bPhone.keys],
  ])("is refused with %s, and changes neither account", async (_case, keys) => {
    const before = await everything(A);
    const mine = await everything(B);

    expect(await enableDevicePush({ endpoint: aPhone.endpoint, keys })).toEqual(HELD_BY_ANOTHER);

    expect(await everything(A)).toEqual(before);
    expect(await everything(B)).toEqual(mine);
  });

  it("works once the holder has turned that device off", async () => {
    actAs(A);
    await disableDevicePush(aPhone.endpoint);
    actAs(B);

    expect(await enableDevicePush(aPhone)).toEqual({ ok: true });

    expect(await endpointsOf(A)).toEqual([aLaptop.endpoint]);
    expect(await endpointsOf(B)).toContain(aPhone.endpoint);
  });
});

/** A browser holding A's phone subscription; once that is dropped, subscribing gives `next`. */
function sharedBrowser(next: ReturnType<typeof device>): BrowserPushManager {
  let current = aPhone;
  const manager: BrowserPushManager = {
    async subscribe() {
      const held = current;
      return {
        endpoint: held.endpoint,
        toJSON: () => held,
        unsubscribe: async () => {
          current = next;
          return true;
        },
      };
    },
    getSubscription: () => manager.subscribe({}),
  };
  return manager;
}

describe("signing out", () => {
  beforeEach(() => actAs(A));

  it("removes the registration of the device signed out on, and no other", async () => {
    await logout(aPhone.endpoint);

    expect(await endpointsOf(A)).toEqual([aLaptop.endpoint]);
    await sendPushToUser(A, buildTestPayload());
    expect(pushedTo()).toEqual([aLaptop.endpoint]);
  });

  it("removes nothing without this account's endpoint", async () => {
    const [aBefore, bBefore] = [await everything(A), await everything(B)];

    // Whatever the client sends, whatever the type says.
    for (const endpoint of [undefined, bPhone.endpoint, { not: "" } as unknown as string]) {
      await logout(endpoint);
    }

    expect(await everything(A)).toEqual(aBefore);
    expect(await everything(B)).toEqual(bBefore);
  });
});

describe("one browser, two accounts", () => {
  // The first account's session ended without signing out (it expired or was revoked by
  // AUTH_SECRET), so its registration is still there.
  it("gives the second account a new subscription, and the old one is tidied away when next sent to", async () => {
    const fresh = device("shared-browser-again");
    actAs(B);
    const before = await everything(A);

    expect(await enableThisDevice(sharedBrowser(fresh), {}, enableDevicePush)).toEqual({
      ok: true,
    });

    expect(await everything(A)).toEqual(before);
    expect(await endpointsOf(B)).toEqual([bPhone.endpoint, fresh.endpoint]);

    // The push service now reports the dropped endpoint gone.
    pushService.sendNotification.mockImplementation(async (to) => {
      if (to.endpoint === aPhone.endpoint) throw Object.assign(new Error(), { statusCode: 410 });
    });

    expect(await sendPushToUser(A, buildTestPayload())).toEqual({ sent: 1, removed: 1, failed: 0 });
    expect(await endpointsOf(A)).toEqual([aLaptop.endpoint]);
    expect(await endpointsOf(B)).toEqual([bPhone.endpoint, fresh.endpoint]);
  });
});
