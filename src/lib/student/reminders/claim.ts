import { prisma } from "@/lib/db";
import type { LocalDate } from "@/lib/time";

export interface ReminderFields {
  sentDateField: "morningSentLocalDate" | "lastChanceSentLocalDate";
  failedAtField: "morningFailedAt" | "lastChanceFailedAt";
}

export interface ObservedReminderState {
  sentLocalDate: LocalDate | null;
  failedAt: Date | null;
}

export interface ReminderClaim {
  keep(): Promise<void>;
  release(failedAt: Date | null): Promise<void>;
}

export async function claimReminder(
  userId: string,
  fields: ReminderFields,
  observed: ObservedReminderState,
  today: LocalDate,
): Promise<ReminderClaim | null> {
  if (!(await claimedForToday(userId, fields, observed, today))) return null;
  return {
    keep: async () => {
      await prisma.reminderState.updateMany({
        where: { userId },
        data: { [fields.failedAtField]: null },
      });
    },
    release: async (failedAt) => {
      await prisma.reminderState.updateMany({
        where: { userId },
        data: { [fields.sentDateField]: observed.sentLocalDate, [fields.failedAtField]: failedAt },
      });
    },
  };
}

async function claimedForToday(
  userId: string,
  fields: ReminderFields,
  observed: ObservedReminderState,
  today: LocalDate,
): Promise<boolean> {
  const neverRecorded = observed.sentLocalDate === null && observed.failedAt === null;
  if (neverRecorded) {
    const created = await prisma.reminderState.createMany({
      data: { userId, [fields.sentDateField]: today },
      skipDuplicates: true,
    });
    if (created.count === 1) return true;
  }
  const updated = await prisma.reminderState.updateMany({
    where: {
      userId,
      [fields.sentDateField]: observed.sentLocalDate,
      [fields.failedAtField]: observed.failedAt,
    },
    data: { [fields.sentDateField]: today },
  });
  return updated.count === 1;
}
