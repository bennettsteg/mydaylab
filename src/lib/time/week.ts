import { localDate } from "./local";
import { addDays, utcMidnightOf } from "./plainDay";

export interface Week {
  start: string;
  end: string;
}

const DAYS_IN_WEEK = 7;

const daysSinceMonday = (day: string) => (utcMidnightOf(day).getUTCDay() + 6) % DAYS_IN_WEEK;

export function weekContaining(day: string): Week {
  const start = addDays(day, -daysSinceMonday(day));
  return { start, end: addDays(start, DAYS_IN_WEEK - 1) };
}

export function weekOf(now: Date, timeZone: string): Week {
  return weekContaining(localDate(now, timeZone));
}

export function daysOfWeek({ start }: Week): string[] {
  return Array.from({ length: DAYS_IN_WEEK }, (_, i) => addDays(start, i));
}

export function isInWeek(day: string, week: Week): boolean {
  return day >= week.start && day <= week.end;
}
