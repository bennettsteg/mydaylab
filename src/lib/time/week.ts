import { localDate } from "./local";
import { addDays, compareLocalDates, type LocalDate, utcMidnightOf } from "./plainDay";

export interface Week {
  start: LocalDate;
  end: LocalDate;
}

const DAYS_IN_WEEK = 7;

const daysSinceMonday = (day: LocalDate) => (utcMidnightOf(day).getUTCDay() + 6) % DAYS_IN_WEEK;

export const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

/** The weekday name of a plain day, with no time zone maths. */
export function weekdayName(day: LocalDate): string {
  return WEEKDAY_NAMES[daysSinceMonday(day)];
}

export function weekContaining(day: LocalDate): Week {
  const start = addDays(day, -daysSinceMonday(day));
  return { start, end: addDays(start, DAYS_IN_WEEK - 1) };
}

export function weekOf(now: Date, timeZone: string): Week {
  return weekContaining(localDate(now, timeZone));
}

export function daysOfWeek({ start }: Week): LocalDate[] {
  return Array.from({ length: DAYS_IN_WEEK }, (_, i) => addDays(start, i));
}

export function isInWeek(day: LocalDate, week: Week): boolean {
  return compareLocalDates(day, week.start) >= 0 && compareLocalDates(day, week.end) <= 0;
}
