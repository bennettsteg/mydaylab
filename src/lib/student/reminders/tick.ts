import { prisma } from "@/lib/db";
import { isDueToday } from "@/lib/student/assignments/status";
import { localDate } from "@/lib/time";
import {
  buildLastChanceReminderPayload,
  buildMorningReminderPayload,
  type PushPayload,
} from "@/lib/push/payload";
import { createPushSender, type PushSender, type PushTransport, type SendResult } from "@/lib/push/send";

import { reminderDue, reminderPending } from "./guard";

export interface ReminderTickDeps {
  now?: () => Date;
  sender?: PushTransport;
  env?: Record<string, string | undefined>;
}

export interface ReminderTickResult {
  usersChecked: number;
  remindersDue: number;
  remindersDelivered: number;
  failures: number;
}

type ReminderOutcome = "not-sent" | "no-device" | "retry-later" | "devices-gone" | "delivered";

const LONGER_THAN_ANY_LOCAL_DAY_MS = 30 * 60 * 60 * 1000;

const REMINDER_KINDS = [
  {
    name: "morning",
    reminderTimeField: "morningReminderTime",
    sentDateField: "morningSentLocalDate",
    failedAtField: "morningFailedAt",
    buildPayload: buildMorningReminderPayload,
  },
  {
    name: "lastChance",
    reminderTimeField: "lastChanceReminderTime",
    sentDateField: "lastChanceSentLocalDate",
    failedAtField: "lastChanceFailedAt",
    buildPayload: buildLastChanceReminderPayload,
  },
] as const satisfies {
  name: string;
  reminderTimeField: "morningReminderTime" | "lastChanceReminderTime";
  sentDateField: "morningSentLocalDate" | "lastChanceSentLocalDate";
  failedAtField: "morningFailedAt" | "lastChanceFailedAt";
  buildPayload: (dueTodayCount: number) => PushPayload;
}[];

function usersWithRemindersOn() {
  return prisma.user.findMany({
    where: { remindersEnabled: true, disabled: false },
    select: {
      id: true,
      timezone: true,
      morningReminderTime: true,
      lastChanceReminderTime: true,
      reminderState: true,
    },
  });
}

type ReminderUser = Awaited<ReturnType<typeof usersWithRemindersOn>>[number];

export async function runReminderTick(
  options: { deps?: ReminderTickDeps } = {},
): Promise<ReminderTickResult> {
  const deps = options.deps ?? {};
  const now = (deps.now ?? (() => new Date()))();

  const push = createPushSender({ transport: deps.sender, env: deps.env });
  const users = await usersWithRemindersOn();

  const result: ReminderTickResult = {
    usersChecked: users.length,
    remindersDue: 0,
    remindersDelivered: 0,
    failures: 0,
  };
  for (const user of users) {
    try {
      await remindUser(user, now, push, result);
    } catch (e) {
      result.failures++;
      console.error(
        `[worker] reminder for user ${user.id} failed:`,
        e instanceof Error ? e.message : e,
      );
    }
  }
  return result;
}

async function remindUser(
  user: ReminderUser,
  now: Date,
  push: PushSender,
  result: ReminderTickResult,
): Promise<void> {
  const dueTodayCount = once(() => countDueToday(user.id, now, user.timezone));

  for (const kind of REMINDER_KINDS) {
    const pending = {
      remindersEnabled: true,
      reminderTime: user[kind.reminderTimeField],
      timeZone: user.timezone,
      lastSentLocalDate: user.reminderState?.[kind.sentDateField] ?? null,
      lastFailedAt: user.reminderState?.[kind.failedAtField] ?? null,
      now,
    };
    if (!reminderPending(pending)) continue;

    const count = await dueTodayCount();
    if (!reminderDue({ ...pending, dueTodayCount: count })) continue;

    result.remindersDue++;
    const sent = await push.sendPushToUser(user.id, kind.buildPayload(count));
    const outcome = reminderOutcome(sent);

    if (outcome === "not-sent") {
      result.failures++;
      console.error(`[worker] ${kind.name} reminder for user ${user.id} not sent: ${sent.error}`);
    }
    if (outcome === "retry-later") {
      await prisma.reminderState.upsert({
        where: { userId: user.id },
        create: { userId: user.id, [kind.failedAtField]: now },
        update: { [kind.failedAtField]: now },
      });
    }
    if (outcome === "delivered" || outcome === "devices-gone") {
      const today = localDate(now, user.timezone);
      await prisma.reminderState.upsert({
        where: { userId: user.id },
        create: { userId: user.id, [kind.sentDateField]: today },
        update: { [kind.sentDateField]: today, [kind.failedAtField]: null },
      });
    }
    if (outcome === "delivered") result.remindersDelivered++;
  }
}

function reminderOutcome(sent: SendResult): ReminderOutcome {
  if (sent.error) return "not-sent";
  if (sent.sent > 0) return "delivered";
  if (sent.failed > 0) return "retry-later";
  if (sent.removed > 0) return "devices-gone";
  return "no-device";
}

function once<T>(compute: () => Promise<T>): () => Promise<T> {
  let value: Promise<T> | undefined;
  return () => (value ??= compute());
}

async function countDueToday(userId: string, now: Date, timeZone: string): Promise<number> {
  const candidates = await prisma.assignment.findMany({
    where: {
      userId,
      dueAt: {
        gte: new Date(now.getTime() - LONGER_THAN_ANY_LOCAL_DAY_MS),
        lte: new Date(now.getTime() + LONGER_THAN_ANY_LOCAL_DAY_MS),
      },
    },
    select: { dueAt: true },
  });
  return candidates.filter((a) => isDueToday(a.dueAt, now, timeZone)).length;
}
