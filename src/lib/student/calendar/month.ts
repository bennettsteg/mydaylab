import { localDate } from "@/lib/time";

export interface YearMonth {
  year: number;
  month: number;
}

export interface DayCell {
  date: string;
  day: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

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

export function monthOf(instant: Date, timeZone: string): YearMonth {
  const [year, month] = localDate(instant, timeZone).split("-").map(Number);
  return { year, month };
}

export function groupByDueDay<T extends { dueAt: Date }>(
  assignments: T[],
  timeZone: string,
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  const sorted = [...assignments].sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
  for (const assignment of sorted) {
    const key = localDate(assignment.dueAt, timeZone);
    const group = groups.get(key);
    if (group) group.push(assignment);
    else groups.set(key, [assignment]);
  }
  return groups;
}
