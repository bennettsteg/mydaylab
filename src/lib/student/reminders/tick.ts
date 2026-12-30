import { prisma } from "@/lib/db";
import { isDueToday } from "@/lib/student/assignments/status";
import { asLocalDate, asTimeOfDay, localDate } from "@/lib/time";
import {
  buildLastChanceReminderPayload,
  buildMorningReminderPayload,
  type PushPayload,
} from "@/lib/push/payload";
import { createPushSender, type PushSender, type PushTransport, type SendResult } from "@/lib/push/send";

import { claimReminder } from "./claim";
import { reminderDue, reminderPending } from "./guard";

export type PushDelivery =
  | { sender: PushTransport; env?: never }
  | { env: Record<string, string | undefined>; sender?: never };

export interface ReminderTickDeps {
  now?: () => Date;
  push?: PushDelivery;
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

  const push = createPushSender({ transport: deps.push?.sender, env: deps.push?.env });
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
    const lastSentLocalDate = user.reminderState?.[kind.sentDateField];
    const pending = {
      remindersEnabled: true,
      reminderTime: asTimeOfDay(user[kind.reminderTimeField]),
      timeZone: user.timezone,
      lastSentLocalDate: lastSentLocalDate ? asLocalDate(lastSentLocalDate) : null,
      lastFailedAt: user.reminderState?.[kind.failedAtField] ?? null,
      now,
    };
    if (!reminderPending(pending)) continue;

    const count = await dueTodayCount();
    if (!reminderDue({ ...pending, dueTodayCount: count })) continue;

    result.remindersDue++;
    const observed = {
      sentLocalDate: pending.lastSentLocalDate,
      failedAt: pending.lastFailedAt,
    };
    const claim = await claimReminder(user.id, kind, observed, localDate(now, user.timezone));
    if (!claim) continue;

    let sent: SendResult;
    try {
      sent = await push.sendPushToUser(user.id, kind.buildPayload(count));
    } catch (e) {
      await claim.release(observed.failedAt);
      throw e;
    }
    const outcome = reminderOutcome(sent);

    if (outcome === "not-sent") {
      result.failures++;
      console.error(`[worker] ${kind.name} reminder for user ${user.id} not sent: ${sent.error}`);
    }
    if (outcome === "delivered" || outcome === "devices-gone") await claim.keep();
    else await claim.release(outcome === "retry-later" ? now : observed.failedAt);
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
