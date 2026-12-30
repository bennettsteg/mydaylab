export interface YearMonth {
  year: number;
  month: number;
}

export interface DayCell {
  date: string;
  day: number;
}

const DAYS_IN_WEEK = 7;

const pad = (n: number) => String(n).padStart(2, "0");

export function monthGrid({ year, month }: YearMonth): (DayCell | null)[][] {
  const leading = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const cells: (DayCell | null)[] = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({ date: `${year}-${pad(month)}-${pad(day)}`, day });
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

export function monthTitle({ year, month }: YearMonth): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
}
