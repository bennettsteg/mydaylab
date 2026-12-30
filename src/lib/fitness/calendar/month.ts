import { MIN_LOG_YEAR } from "@/lib/fitness/logs/validation";
import { type LocalDate, monthOfDay, parseLocalDate, type YearMonth } from "@/lib/time";

const pad = (n: number) => String(n).padStart(2, "0");

const MAX_YEAR = 9999;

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

export function parseDayParam(value: unknown): LocalDate | null {
  const day = parseLocalDate(value);
  if (!day) return null;
  const { year } = monthOfDay(day);
  return year < MIN_LOG_YEAR || year > MAX_YEAR ? null : day;
}

export function groupLogsByDay<T extends { date: LocalDate }>(logs: T[]): Map<LocalDate, T[]> {
  const groups = new Map<LocalDate, T[]>();
  for (const log of logs) {
    const group = groups.get(log.date);
    if (group) group.push(log);
    else groups.set(log.date, [log]);
  }
  return groups;
}
