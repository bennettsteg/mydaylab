import { dayFromNumber, dayNumber, utcMidnightOf } from "@/lib/fitness/plainDay";
import { localDate } from "@/lib/time";

export interface Week {
  start: string;
  end: string;
}

export function daysSince(day: string, today: string): number {
  return dayNumber(today) - dayNumber(day);
}

export function daysAgoLabel(days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

const daysSinceMonday = (day: string) => (utcMidnightOf(day).getUTCDay() + 6) % 7;

export function weekOf(now: Date, timeZone: string): Week {
  const today = localDate(now, timeZone);
  const monday = dayNumber(today) - daysSinceMonday(today);
  return { start: dayFromNumber(monday), end: dayFromNumber(monday + 6) };
}

export function isInWeekOf(day: string, week: Week): boolean {
  return day >= week.start && day <= week.end;
}
