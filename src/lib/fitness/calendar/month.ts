import { MIN_LOG_YEAR } from "@/lib/fitness/logs/validation";

export interface YearMonth {
  year: number;
  month: number;
}

export interface DayCell {
  date: string;
  day: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

const MAX_YEAR = 9999;

export function monthGrid({ year, month }: YearMonth): (DayCell | null)[][] {
  const leading = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const cells: (DayCell | null)[] = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({ date: `${year}-${pad(month)}-${pad(day)}`, day });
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

export function monthOfDay(day: string): YearMonth {
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) };
}

export function monthBounds(value: YearMonth): { from: string; before: string } {
  const next = shiftMonth(value, 1);
  return {
    from: `${value.year}-${pad(value.month)}-01`,
    before: `${next.year}-${pad(next.month)}-01`,
  };
}

export function monthParam({ year, month }: YearMonth): string {
  return `${year}-${pad(month)}`;
}

const isWholeNumber = (value: unknown): value is number => Number.isInteger(value);

export function parseYearMonth(value: unknown): YearMonth | null {
  if (typeof value !== "object" || value === null) return null;
  const { year, month } = value as Partial<Record<keyof YearMonth, unknown>>;
  if (!isWholeNumber(year) || !isWholeNumber(month)) return null;
  if (year < MIN_LOG_YEAR || year > MAX_YEAR || month < 1 || month > 12) return null;
  return { year, month };
}

export function parseMonthParam(value: unknown): YearMonth | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  return parseYearMonth({ year: Number(match[1]), month: Number(match[2]) });
}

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

export function monthTitle({ year, month }: YearMonth): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
}

export function groupLogsByDay<T extends { date: string }>(logs: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const log of logs) {
    const group = groups.get(log.date);
    if (group) group.push(log);
    else groups.set(log.date, [log]);
  }
  return groups;
}
