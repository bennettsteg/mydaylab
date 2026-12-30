import { type LocalDate, localDateOf } from "./plainDay";

export interface YearMonth {
  year: number;
  month: number;
}

export interface DayCell {
  date: LocalDate;
  day: number;
}

const DAYS_IN_WEEK = 7;

export function monthGrid({ year, month }: YearMonth): (DayCell | null)[][] {
  const leading = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const cells: (DayCell | null)[] = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({ date: localDateOf(year, month, day), day });
  }
  while (cells.length % DAYS_IN_WEEK !== 0) cells.push(null);

  const weeks: (DayCell | null)[][] = [];
  for (let i = 0; i < cells.length; i += DAYS_IN_WEEK) weeks.push(cells.slice(i, i + DAYS_IN_WEEK));
  return weeks;
}

export function shiftMonth({ year, month }: YearMonth, delta: number): YearMonth {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function monthOfDay(day: LocalDate): YearMonth {
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) };
}

export function monthBounds(value: YearMonth): { from: LocalDate; before: LocalDate } {
  const next = shiftMonth(value, 1);
  return {
    from: localDateOf(value.year, value.month, 1),
    before: localDateOf(next.year, next.month, 1),
  };
}

export function monthTitle({ year, month }: YearMonth): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
}
