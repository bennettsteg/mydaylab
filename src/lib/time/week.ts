import { localDate } from "./local";
import { addDays, compareLocalDates, type LocalDate, utcMidnightOf } from "./plainDay";

export interface Week {
  start: LocalDate;
  end: LocalDate;
}

const DAYS_IN_WEEK = 7;

const daysSinceMonday = (day: LocalDate) => (utcMidnightOf(day).getUTCDay() + 6) % DAYS_IN_WEEK;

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
