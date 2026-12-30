import { localDate, localTimeOfDay } from "@/lib/time";

export const REMINDER_RETRY_MS = 15 * 60 * 1000;

export interface ReminderGuardInput {
  remindersEnabled: boolean;
  reminderTime: string;
  timeZone: string;
  lastSentLocalDate: string | null;
  lastFailedAt?: Date | null;
  dueTodayCount: number;
  now: Date;
}

export function reminderDue({
  remindersEnabled,
  reminderTime,
  timeZone,
  lastSentLocalDate,
  lastFailedAt = null,
  dueTodayCount,
  now,
}: ReminderGuardInput): boolean {
  if (!remindersEnabled) return false;
  if (dueTodayCount < 1) return false;
  if (localDate(now, timeZone) === lastSentLocalDate) return false;
  if (lastFailedAt && now.getTime() - lastFailedAt.getTime() < REMINDER_RETRY_MS) return false;
  return localTimeOfDay(now, timeZone) >= reminderTime;
}
