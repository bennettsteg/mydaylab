/**
 * Month geometry for the Fitness Log calendar, and the grouping of Logs under their days. Pure,
 * and free of timezones on purpose: a Workout Log's day is a plain `YYYY-MM-DD` chosen when it
 * was made, so nothing here turns an instant into a day. (Student has month maths of its own;
 * Sub-apps never import each other, so this is a separate copy, which also has no use for
 * Student's instant-to-month conversion.)
 */

import { MIN_LOG_YEAR } from "@/lib/fitness/logs/validation";

export interface YearMonth {
  year: number;
  month: number; // 1-12
}

export interface DayCell {
  /** The calendar date, `YYYY-MM-DD`; the key used by `groupLogsByDay`. */
  key: string;
  /** Day of the month, 1-31. */
  day: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The last year a month or day link is accepted for. */
const MAX_YEAR = 9999;

/**
 * The month as Sunday-first weeks of seven cells. Days of the neighbouring months are `null`
 * (drawn as empty cells), so a month takes four to six rows.
 */
export function monthGrid({ year, month }: YearMonth): (DayCell | null)[][] {
  // Calendar arithmetic only, so UTC avoids any daylight-saving surprises.
  const leading = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const cells: (DayCell | null)[] = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({ key: `${year}-${pad(month)}-${pad(day)}`, day });
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (DayCell | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function shiftMonth({ year, month }: YearMonth, delta: number): YearMonth {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** The month a stored day (`YYYY-MM-DD`) belongs to. */
export function monthOfDay(day: string): YearMonth {
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) };
}

/** The first day of a month and the first day of the next, both `YYYY-MM-DD`: `from <= day < before`. */
export function monthBounds(value: YearMonth): { from: string; before: string } {
  const next = shiftMonth(value, 1);
  return {
    from: `${value.year}-${pad(value.month)}-01`,
    before: `${next.year}-${pad(next.month)}-01`,
  };
}

/** `YYYY-MM`, how a month travels in a link. */
export function monthParam({ year, month }: YearMonth): string {
  return `${year}-${pad(month)}`;
}

/** A month from a link's `YYYY-MM`, or null when it is anything else (links are user input). */
export function parseMonthParam(value: unknown): YearMonth | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < MIN_LOG_YEAR || year > MAX_YEAR || month < 1 || month > 12) return null;
  return { year, month };
}

/** A real calendar day from a link's `YYYY-MM-DD`, or null. */
export function parseDayParam(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < MIN_LOG_YEAR || year > MAX_YEAR) return null;
  const real = new Date(Date.UTC(year, month - 1, day));
  return real.getUTCFullYear() === year && real.getUTCMonth() === month - 1 && real.getUTCDate() === day
    ? value
    : null;
}

/** "December 2026". */
export function monthTitle({ year, month }: YearMonth): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
}

/** Groups by the stored day each carries, keeping the order given within a day. */
export function groupLogsByDay<T extends { date: string }>(logs: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const log of logs) {
    const group = groups.get(log.date);
    if (group) group.push(log);
    else groups.set(log.date, [log]);
  }
  return groups;
}
