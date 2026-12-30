const MS_PER_DAY = 86_400_000;

const PLAIN_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function utcMidnightOf(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function dayOfUtcMidnight(midnight: Date): string {
  return midnight.toISOString().slice(0, 10);
}

export function dayNumber(day: string): number {
  return Math.round(utcMidnightOf(day).getTime() / MS_PER_DAY);
}

export function dayFromNumber(dayNumber: number): string {
  return dayOfUtcMidnight(new Date(dayNumber * MS_PER_DAY));
}

export function addDays(day: string, delta: number): string {
  return dayFromNumber(dayNumber(day) + delta);
}

export function isCalendarDay(value: string): boolean {
  const match = PLAIN_DAY.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
}
