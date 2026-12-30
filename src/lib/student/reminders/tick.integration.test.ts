import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import type { PushTransport } from "@/lib/push/send";

import { runReminderTick } from "./tick";

const RUN = `${process.pid}-${Date.now()}`;
const USER = `reminder-tick-${RUN}`;
const OTHER = `reminder-tick-other-${RUN}`;
const ENDPOINT_A = `https://push.example/${RUN}/a`;
const ENDPOINT_B = `https://push.example/${RUN}/b`;

const EIGHT_AM = new Date("2026-10-26T08:00:00-04:00");
const SEVEN_AM = new Date("2026-10-26T07:00:00-04:00");
const NOON = new Date("2026-10-26T12:00:00-04:00");
const ELEVEN_THIRTY_PM = new Date("2026-10-26T23:30:00-04:00");
const NEXT_DAY_EIGHT_AM = new Date("2026-10-27T08:00:00-04:00");
const NEXT_DAY_NINE_AM = new Date("2026-10-27T09:00:00-04:00");
const NEXT_DAY_ELEVEN_THIRTY_PM = new Date("2026-10-27T23:30:00-04:00");

const MORNING_TIME_AFTER_LAST_CHANCE = "23:59";

let courseId: string;

function fakeSender(failWith: Record<string, number> = {}) {
  const calls: { endpoint: string; body: { title: string; body: string; url: string } }[] = [];
  const sender: PushTransport = async (subscription, body) => {
    const status = failWith[subscription.endpoint];
    if (status) throw Object.assign(new Error("push service said no"), { statusCode: status });
    calls.push({ endpoint: subscription.endpoint, body: JSON.parse(body) });
  };
  return { sender, calls };
}

async function tick(now: Date, failWith: Record<string, number> = {}) {
  const push = fakeSender(failWith);
  const result = await runReminderTick({ deps: { now: () => now, push: { sender: push.sender } } });
  return { result, calls: push.calls.filter((c) => c.endpoint.includes(RUN)) };
}

async function addAssignment(dueAt: string, title = "Essay") {
  await prisma.assignment.create({ data: { userId: USER, courseId, title, dueAt: new Date(dueAt) } });
}

async function addDevice(endpoint: string) {
  await prisma.pushSubscription.create({ data: { userId: USER, endpoint, p256dh: "p", auth: "a" } });
}

async function lastMorningSent() {
  const state = await prisma.reminderState.findUnique({ where: { userId: USER } });
  return state?.morningSentLocalDate ?? null;
}

async function lastChanceSent() {
  const state = await prisma.reminderState.findUnique({ where: { userId: USER } });
  return state?.lastChanceSentLocalDate ?? null;
}

beforeAll(async () => {
  await prisma.user.create({ data: { id: USER } });
  await prisma.user.create({ data: { id: OTHER } });
  const course = await prisma.course.create({
    data: { userId: USER, name: "Biology", daysOfWeek: ["MONDAY"], startTime: "09:00", endTime: "10:00" },
  });
  courseId = course.id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [USER, OTHER] } } });
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.assignment.deleteMany({ where: { userId: USER } });
  await prisma.pushSubscription.deleteMany({ where: { userId: USER } });
  await prisma.reminderState.deleteMany({ where: { userId: USER } });
  await prisma.user.update({
    where: { id: USER },
    data: {
      timezone: "America/New_York",
      morningReminderTime: "08:00",
      lastChanceReminderTime: "23:30",
      remindersEnabled: true,
      disabled: false,
    },
  });
  await addAssignment("2026-10-26T23:59:00-04:00");
  await addDevice(ENDPOINT_A);
  await addDevice(ENDPOINT_B);
});

describe("runReminderTick", () => {
  it("sends one count-only digest per device at the Morning Reminder time and records the local date", async () => {
    const { calls } = await tick(EIGHT_AM);

    expect(calls.map((c) => c.endpoint).sort()).toEqual([ENDPOINT_A, ENDPOINT_B]);
    for (const call of calls) {
      expect(call.body).toEqual({ title: "MyDayLab", body: "1 assignment due today", url: "/student/assignments" });
    }
    expect(await lastMorningSent()).toBe("2026-10-26");
    expect(await lastChanceSent()).toBeNull();
  });

  it("counts only the Assignments due today in the student's timezone, and never shows titles", async () => {
    await addAssignment("2026-10-26T10:00:00-04:00", "Quiz: secret title");
    await addAssignment("2026-10-27T00:30:00-04:00", "Tomorrow's lab");
    await addAssignment("2026-10-25T23:00:00-04:00", "Yesterday's lab");

    const { calls } = await tick(EIGHT_AM);

    expect(calls[0].body.body).toBe("2 assignments due today");
    expect(JSON.stringify(calls)).not.toContain("secret title");
  });

  it("sends nothing before the reminder time, then sends once it is reached", async () => {
    const early = await tick(SEVEN_AM);
    expect(early.calls).toHaveLength(0);
    expect(await lastMorningSent()).toBeNull();

    const onTime = await tick(EIGHT_AM);
    expect(onTime.calls).toHaveLength(2);
  });

  it("never sends a second Morning Reminder on the same local day, across ticks or a restart", async () => {
    await tick(EIGHT_AM);

    for (const now of [new Date(EIGHT_AM.getTime() + 5 * 60_000), NOON]) {
      const again = await tick(now);
      expect(again.calls).toHaveLength(0);
    }
  });

  it("sends again the next local day when something is due then", async () => {
    await tick(EIGHT_AM);
    await addAssignment("2026-10-27T23:59:00-04:00");

    const next = await tick(NEXT_DAY_NINE_AM);

    expect(next.calls).toHaveLength(2);
    expect(await lastMorningSent()).toBe("2026-10-27");
  });

  it("sends nothing on a day with nothing due, and records nothing", async () => {
    await prisma.assignment.deleteMany({ where: { userId: USER } });
    await addAssignment("2026-10-27T23:59:00-04:00");

    const { calls } = await tick(EIGHT_AM);

    expect(calls).toHaveLength(0);
    expect(await lastMorningSent()).toBeNull();
  });

  it("sends nothing while reminders are disabled, and keeps the device registrations", async () => {
    await prisma.user.update({ where: { id: USER }, data: { remindersEnabled: false } });

    const { calls } = await tick(EIGHT_AM);

    expect(calls).toHaveLength(0);
    expect(await prisma.pushSubscription.count({ where: { userId: USER } })).toBe(2);
  });

  it("sends nothing to a disabled account, and resumes once it is enabled again", async () => {
    await prisma.user.update({ where: { id: USER }, data: { disabled: true } });

    const disabled = await tick(EIGHT_AM);

    expect(disabled.calls).toHaveLength(0);
    expect(await lastMorningSent()).toBeNull();

    await prisma.user.update({ where: { id: USER }, data: { disabled: false } });
    expect((await tick(NOON)).calls).toHaveLength(2);
  });

  it("evaluates each user in their own timezone", async () => {
    await prisma.user.update({
      where: { id: USER },
      data: { timezone: "UTC", morningReminderTime: "12:00" },
    });
    await addAssignment("2026-10-26T20:00:00Z");
    const before = await tick(new Date("2026-10-26T11:59:00Z"));
    expect(before.calls).toHaveLength(0);
    const after = await tick(new Date("2026-10-26T12:00:00Z"));
    expect(after.calls[0].body.body).toBe("1 assignment due today");
  });

  it("does not record a day when the user has no device, so a device enabled later still gets it", async () => {
    await prisma.pushSubscription.deleteMany({ where: { userId: USER } });
    const none = await tick(EIGHT_AM);
    expect(none.calls).toHaveLength(0);
    expect(await lastMorningSent()).toBeNull();

    await addDevice(ENDPOINT_A);
    const later = await tick(NOON);
    expect(later.calls.map((c) => c.endpoint)).toEqual([ENDPOINT_A]);
    expect(await lastMorningSent()).toBe("2026-10-26");
  });

  it("records the day and deletes the device when the push service says it is gone", async () => {
    const { calls } = await tick(EIGHT_AM, { [ENDPOINT_A]: 410, [ENDPOINT_B]: 404 });

    expect(calls).toHaveLength(0);
    expect(await prisma.pushSubscription.count({ where: { userId: USER } })).toBe(0);
    expect(await lastMorningSent()).toBe("2026-10-26");
  });

  it("retries every 15 minutes after every send fails, then records the day on success", async () => {
    const outage = { [ENDPOINT_A]: 500, [ENDPOINT_B]: 503 };
    const later = (minutes: number) => new Date(EIGHT_AM.getTime() + minutes * 60 * 1000);

    await tick(EIGHT_AM, outage);
    expect(await lastMorningSent()).toBeNull();

    expect((await tick(later(10))).calls).toHaveLength(0);

    await tick(later(15), outage);
    expect((await tick(later(20))).calls).toHaveLength(0);

    const retry = await tick(later(30));
    expect(retry.calls).toHaveLength(2);
    expect(await lastMorningSent()).toBe("2026-10-26");
    expect((await tick(later(60))).calls).toHaveLength(0);
    expect(await prisma.pushSubscription.count({ where: { userId: USER } })).toBe(2);
  });

  it("stops retrying at local midnight and starts fresh the next day", async () => {
    await tick(EIGHT_AM, { [ENDPOINT_A]: 500, [ENDPOINT_B]: 503 });
    expect(await lastMorningSent()).toBeNull();

    expect((await tick(NEXT_DAY_EIGHT_AM)).calls).toHaveLength(0);
  });

  it("does not resend to the devices that got it when another device fails", async () => {
    const first = await tick(EIGHT_AM, { [ENDPOINT_B]: 500 });
    expect(first.calls.map((c) => c.endpoint)).toEqual([ENDPOINT_A]);

    const again = await tick(NOON);
    expect(again.calls).toHaveLength(0);
  });

  it("does not record the day when pushes cannot be sent at all (not configured)", async () => {
    const result = await runReminderTick({
      deps: { now: () => EIGHT_AM, push: { env: {} } },
    });

    expect(result.failures).toBeGreaterThanOrEqual(1);
    expect(await lastMorningSent()).toBeNull();
  });

  it("ignores users who have reminders on but no Assignments or devices", async () => {
    await prisma.user.update({ where: { id: OTHER }, data: { remindersEnabled: true } });

    const { calls } = await tick(EIGHT_AM);

    expect(calls).toHaveLength(2);
    expect(await prisma.reminderState.findUnique({ where: { userId: OTHER } })).toBeNull();
  });

  describe("two workers ticking at once", () => {
    const slowSender = (calls: string[], failWith: Record<string, number> = {}): PushTransport =>
      async (subscription) => {
        await new Promise((resolve) => setTimeout(resolve, 100));
        const status = failWith[subscription.endpoint];
        if (status) throw Object.assign(new Error("push service said no"), { statusCode: status });
        calls.push(subscription.endpoint);
      };

    const bothTick = (now: Date, sender: PushTransport) =>
      Promise.all([
        runReminderTick({ deps: { now: () => now, push: { sender } } }),
        runReminderTick({ deps: { now: () => now, push: { sender } } }),
      ]);

    async function failedAt() {
      const state = await prisma.reminderState.findUnique({ where: { userId: USER } });
      return state?.morningFailedAt ?? null;
    }

    it("sends each device the Morning Reminder once, not once per worker", async () => {
      const calls: string[] = [];

      await bothTick(EIGHT_AM, slowSender(calls));

      expect(calls.filter((e) => e.includes(RUN)).sort()).toEqual([ENDPOINT_A, ENDPOINT_B]);
      expect(await lastMorningSent()).toBe("2026-10-26");
    });

    it("sends the Morning and Last-chance Reminders of one day once each", async () => {
      await prisma.user.update({ where: { id: USER }, data: { lastChanceReminderTime: "08:00" } });
      const calls: string[] = [];

      await bothTick(EIGHT_AM, slowSender(calls));

      expect(calls.filter((e) => e.includes(RUN))).toHaveLength(4);
      expect(await lastMorningSent()).toBe("2026-10-26");
      expect(await lastChanceSent()).toBe("2026-10-26");
    });

    it("attempts a transiently failing send once, records the failure, and retries 15 minutes later", async () => {
      const outage = { [ENDPOINT_A]: 500, [ENDPOINT_B]: 503 };
      const attempts: string[] = [];
      const failingSender: PushTransport = async (subscription) => {
        await new Promise((resolve) => setTimeout(resolve, 100));
        attempts.push(subscription.endpoint);
        throw Object.assign(new Error("down"), { statusCode: outage[subscription.endpoint as keyof typeof outage] });
      };

      await bothTick(EIGHT_AM, failingSender);

      expect(attempts.filter((e) => e.includes(RUN))).toHaveLength(2);
      expect(await lastMorningSent()).toBeNull();
      expect(await failedAt()).not.toBeNull();

      const retry = await tick(new Date(EIGHT_AM.getTime() + 15 * 60_000));
      expect(retry.calls).toHaveLength(2);
      expect(await lastMorningSent()).toBe("2026-10-26");
    });

    it("leaves nothing recorded when no device is registered, so a device added later still gets it", async () => {
      await prisma.pushSubscription.deleteMany({ where: { userId: USER } });
      const calls: string[] = [];

      await bothTick(EIGHT_AM, slowSender(calls));

      expect(calls.filter((e) => e.includes(RUN))).toHaveLength(0);
      expect(await lastMorningSent()).toBeNull();
      expect(await failedAt()).toBeNull();

      await addDevice(ENDPOINT_A);
      expect((await tick(NOON)).calls.map((c) => c.endpoint)).toEqual([ENDPOINT_A]);
    });

    it("leaves nothing recorded when pushes cannot be sent at all, so fixing the keys sends it the same day", async () => {
      await Promise.all([
        runReminderTick({ deps: { now: () => EIGHT_AM, push: { env: {} } } }),
        runReminderTick({ deps: { now: () => EIGHT_AM, push: { env: {} } } }),
      ]);

      expect(await lastMorningSent()).toBeNull();
      expect(await failedAt()).toBeNull();
      expect((await tick(NOON)).calls).toHaveLength(2);
    });
  });

  describe("the Last-chance Reminder", () => {
    it("sends independently of the Morning Reminder, with a distinct body, and both can fire the same day", async () => {
      const morning = await tick(EIGHT_AM);
      expect(morning.calls).toHaveLength(2);

      const lastChance = await tick(ELEVEN_THIRTY_PM);

      expect(lastChance.calls).toHaveLength(2);
      for (const call of lastChance.calls) {
        expect(call.body).toEqual({
          title: "MyDayLab",
          body: "Last chance: 1 assignment due today",
          url: "/student/assignments",
        });
      }
      expect(await lastMorningSent()).toBe("2026-10-26");
      expect(await lastChanceSent()).toBe("2026-10-26");
    });

    it("fires even when the Morning Reminder's own time hasn't been reached yet that day", async () => {
      await prisma.user.update({
        where: { id: USER },
        data: { morningReminderTime: MORNING_TIME_AFTER_LAST_CHANCE },
      });

      const { calls } = await tick(ELEVEN_THIRTY_PM);

      expect(calls).toHaveLength(2);
      for (const call of calls) {
        expect(call.body.body).toBe("Last chance: 1 assignment due today");
      }
      expect(await lastMorningSent()).toBeNull();
      expect(await lastChanceSent()).toBe("2026-10-26");
    });

    it("re-checks what's due today at its own send time, and stays silent if nothing still is", async () => {
      await tick(EIGHT_AM);
      await prisma.assignment.deleteMany({ where: { userId: USER } });

      const { calls } = await tick(ELEVEN_THIRTY_PM);

      expect(calls).toHaveLength(0);
      expect(await lastChanceSent()).toBeNull();
    });

    it("never sends a second Last-chance Reminder on the same local day", async () => {
      await tick(ELEVEN_THIRTY_PM);

      const again = await tick(new Date(ELEVEN_THIRTY_PM.getTime() + 5 * 60_000));

      expect(again.calls).toHaveLength(0);
    });

    it("sends again the next local day when something is due then", async () => {
      await prisma.user.update({
      where: { id: USER },
      data: { morningReminderTime: MORNING_TIME_AFTER_LAST_CHANCE },
    });
      await tick(ELEVEN_THIRTY_PM);
      await addAssignment(NEXT_DAY_ELEVEN_THIRTY_PM.toISOString());

      const next = await tick(NEXT_DAY_ELEVEN_THIRTY_PM);

      expect(next.calls).toHaveLength(2);
      expect(await lastChanceSent()).toBe("2026-10-27");
    });
  });
});
