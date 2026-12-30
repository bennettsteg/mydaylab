import { prisma } from "@/lib/db";
import { isDueToday } from "@/lib/student/assignments/status";
import { localDate } from "@/lib/time";
import {
  buildLastChanceReminderPayload,
  buildMorningReminderPayload,
  type PushPayload,
} from "@/lib/push/payload";
import { sendPushToUser, type SendOptions } from "@/lib/push/send";

import { reminderDue } from "./guard";

export interface ReminderTickDeps {
  now?: () => Date;
  sender?: SendOptions["sender"];
  env?: SendOptions["env"];
}

export interface ReminderTickResult {
  checked: number;
  due: number;
  delivered: number;
  errors: number;
}

const DAY_WINDOW_MS = 30 * 60 * 60 * 1000;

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

export async function runReminderTick(
  options: { deps?: ReminderTickDeps } = {},
): Promise<ReminderTickResult> {
  const deps = options.deps ?? {};
  const now = (deps.now ?? (() => new Date()))();

  const users = await prisma.user.findMany({
    where: { remindersEnabled: true, disabled: false },
    select: {
      id: true,
      timezone: true,
      morningReminderTime: true,
      lastChanceReminderTime: true,
      reminderState: true,
    },
  });

  const result: ReminderTickResult = { checked: users.length, due: 0, delivered: 0, errors: 0 };
  for (const user of users) {
    try {
      let dueTodayCount: number | null = null;
      const getDueTodayCount = async () => {
        dueTodayCount ??= await countDueToday(user.id, now, user.timezone);
        return dueTodayCount;
      };

      for (const kind of REMINDER_KINDS) {
        const guard = {
          remindersEnabled: true,
          reminderTime: user[kind.reminderTimeField],
          timeZone: user.timezone,
          lastSentLocalDate: user.reminderState?.[kind.sentDateField] ?? null,
          lastFailedAt: user.reminderState?.[kind.failedAtField] ?? null,
          now,
        };
        if (!reminderDue({ ...guard, dueTodayCount: 1 })) continue;

        const count = await getDueTodayCount();
        if (!reminderDue({ ...guard, dueTodayCount: count })) continue;

        result.due++;
        const sent = await sendPushToUser(user.id, kind.buildPayload(count), {
          sender: deps.sender,
          env: deps.env,
        });

        if (sent.error) {
          result.errors++;
          console.error(`[worker] ${kind.name} reminder for user ${user.id} not sent: ${sent.error}`);
          continue;
        }
        if (sent.sent + sent.removed + sent.failed === 0) continue;

        if (sent.sent === 0 && sent.failed > 0) {
          await prisma.reminderState.upsert({
            where: { userId: user.id },
            create: { userId: user.id, [kind.failedAtField]: now },
            update: { [kind.failedAtField]: now },
          });
          continue;
        }

        const today = localDate(now, user.timezone);
        await prisma.reminderState.upsert({
          where: { userId: user.id },
          create: { userId: user.id, [kind.sentDateField]: today },
          update: { [kind.sentDateField]: today, [kind.failedAtField]: null },
        });
        if (sent.sent > 0) result.delivered++;
      }
    } catch (e) {
      result.errors++;
      console.error(
        `[worker] reminder for user ${user.id} failed:`,
        e instanceof Error ? e.message : e,
      );
    }
  }
  return result;
}

async function countDueToday(userId: string, now: Date, timeZone: string): Promise<number> {
  const candidates = await prisma.assignment.findMany({
    where: {
      userId,
      dueAt: {
        gte: new Date(now.getTime() - DAY_WINDOW_MS),
        lte: new Date(now.getTime() + DAY_WINDOW_MS),
      },
    },
    select: { dueAt: true },
  });
  return candidates.filter((a) => isDueToday(a.dueAt, now, timeZone)).length;
}
