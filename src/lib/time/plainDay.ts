declare const localDateBrand: unique symbol;

export type LocalDate = string & { readonly [localDateBrand]: true };

const MS_PER_DAY = 86_400_000;

const PLAIN_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n: number) => String(n).padStart(2, "0");

export function asLocalDate(value: string): LocalDate {
  return value as LocalDate;
}

export function localDateOf(year: number, month: number, day: number): LocalDate {
  return asLocalDate(`${year}-${pad(month)}-${pad(day)}`);
}

export function parseLocalDate(value: unknown): LocalDate | null {
  if (typeof value !== "string") return null;
  const match = PLAIN_DAY.exec(value);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  const isRealDay =
    utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
  return isRealDay ? asLocalDate(value) : null;
}

export function compareLocalDates(a: LocalDate, b: LocalDate): number {
  return dayNumber(a) - dayNumber(b);
}

export function utcMidnightOf(day: LocalDate): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function dayOfUtcMidnight(midnight: Date): LocalDate {
  return asLocalDate(midnight.toISOString().slice(0, 10));
}

export function dayNumber(day: LocalDate): number {
  return Math.round(utcMidnightOf(day).getTime() / MS_PER_DAY);
}

export function dayFromNumber(dayNumber: number): LocalDate {
  return dayOfUtcMidnight(new Date(dayNumber * MS_PER_DAY));
}

export function addDays(day: LocalDate, delta: number): LocalDate {
  return dayFromNumber(dayNumber(day) + delta);
}
