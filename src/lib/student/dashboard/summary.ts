import { localDate } from "@/lib/time";

export interface SummaryStats {
  dueThisWeek: number;
  nextDueAt: Date | null;
  openCount: number;
  coursesWithOpenWork: number;
}

export interface WeekDay {
  date: string;
  mondayBasedWeekday: number;
  dayOfMonth: number;
  dueCount: number;
  isToday: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");

function weekDates(now: Date, timeZone: string): string[] {
  const [year, month, day] = localDate(now, timeZone).split("-").map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));
  const sinceMonday = (today.getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1, day - sinceMonday + i));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  });
}

export function summaryStats(
  assignments: { courseId: string; dueAt: Date }[],
  now: Date,
  timeZone: string,
): SummaryStats {
  const week = new Set(weekDates(now, timeZone));
  let dueThisWeek = 0;
  let nextDueAt: Date | null = null;
  for (const { dueAt } of assignments) {
    if (week.has(localDate(dueAt, timeZone))) dueThisWeek++;
    if (dueAt.getTime() >= now.getTime() && (!nextDueAt || dueAt < nextDueAt)) nextDueAt = dueAt;
  }
  return {
    dueThisWeek,
    nextDueAt,
    openCount: assignments.length,
    coursesWithOpenWork: new Set(assignments.map((a) => a.courseId)).size,
  };
}

export function weekStrip(
  assignments: { dueAt: Date }[],
  now: Date,
  timeZone: string,
): WeekDay[] {
  const today = localDate(now, timeZone);
  const counts = new Map<string, number>();
  for (const { dueAt } of assignments) {
    const key = localDate(dueAt, timeZone);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return weekDates(now, timeZone).map((date, mondayBasedWeekday) => ({
    date,
    mondayBasedWeekday,
    dayOfMonth: Number(date.slice(8)),
    dueCount: counts.get(date) ?? 0,
    isToday: date === today,
  }));
}
