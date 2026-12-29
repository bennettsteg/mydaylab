/**
 * Date maths for the Fitness Dashboard. Pure: a Workout Log's date is a plain `YYYY-MM-DD` with no
 * instant behind it, and "today" and "this week" come from the current time and the Account's
 * IANA timezone, never the server's. Calendar arithmetic runs in UTC, which has no daylight
 * saving, so a span of days is always a whole number.
 *
 * The week is Monday to Sunday, the same convention as the rest of the app (the Student
 * Dashboard's week strip); it is restated here because Fitness code can't import Student code.
 */

import { localDate } from "@/lib/time";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface Week {
  /** The Monday, `YYYY-MM-DD`. */
  start: string;
  /** The Sunday, `YYYY-MM-DD`. */
  end: string;
}

const utcMidnight = (day: string) => Date.parse(`${day}T00:00:00Z`);
const dayString = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Whole days from `day` to `today`, both `YYYY-MM-DD`: 0 the same day, negative when `day` is later. */
export function daysSince(day: string, today: string): number {
  return Math.round((utcMidnight(today) - utcMidnight(day)) / DAY_MS);
}

/** "Today", "Yesterday", "3 days ago". A day that is ahead of today (a timezone change) is "Today". */
export function daysAgoLabel(days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

/** The Monday-Sunday week containing `now`'s local day in `timeZone`. */
export function weekOf(now: Date, timeZone: string): Week {
  const today = utcMidnight(localDate(now, timeZone));
  const sinceMonday = (new Date(today).getUTCDay() + 6) % 7;
  const start = today - sinceMonday * DAY_MS;
  return { start: dayString(start), end: dayString(start + 6 * DAY_MS) };
}

/** Whether `day` (`YYYY-MM-DD`) falls inside `week`, ends included. */
export function isInWeekOf(day: string, week: Week): boolean {
  return day >= week.start && day <= week.end;
}
