import { localDate } from "@/lib/time";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface Week {
  start: string;
  end: string;
}

const utcMidnight = (day: string) => Date.parse(`${day}T00:00:00Z`);
const dayString = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function daysSince(day: string, today: string): number {
  return Math.round((utcMidnight(today) - utcMidnight(day)) / DAY_MS);
}

export function daysAgoLabel(days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

export function weekOf(now: Date, timeZone: string): Week {
  const today = utcMidnight(localDate(now, timeZone));
  const sinceMonday = (new Date(today).getUTCDay() + 6) % 7;
  const start = today - sinceMonday * DAY_MS;
  return { start: dayString(start), end: dayString(start + 6 * DAY_MS) };
}

export function isInWeekOf(day: string, week: Week): boolean {
  return day >= week.start && day <= week.end;
}
