import {
  hasReachedTimeOfDay,
  type LocalDate,
  localDate,
  localTimeOfDay,
  type TimeOfDay,
} from "@/lib/time";

export const REMINDER_RETRY_MS = 15 * 60 * 1000;

export interface ReminderPendingInput {
  remindersEnabled: boolean;
  reminderTime: TimeOfDay;
  timeZone: string;
  lastSentLocalDate: LocalDate | null;
  lastFailedAt?: Date | null;
  now: Date;
}

export interface ReminderGuardInput extends ReminderPendingInput {
  dueTodayCount: number;
}

export function reminderPending({
  remindersEnabled,
  reminderTime,
  timeZone,
  lastSentLocalDate,
  lastFailedAt = null,
  now,
}: ReminderPendingInput): boolean {
  if (!remindersEnabled) return false;
  if (localDate(now, timeZone) === lastSentLocalDate) return false;
  if (lastFailedAt && now.getTime() - lastFailedAt.getTime() < REMINDER_RETRY_MS) return false;
  return hasReachedTimeOfDay(localTimeOfDay(now, timeZone), reminderTime);
}

export function reminderDue(input: ReminderGuardInput): boolean {
  return input.dueTodayCount >= 1 && reminderPending(input);
}
