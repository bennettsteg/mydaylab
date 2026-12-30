const PLAIN_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isCalendarDay(value: string): boolean {
  const match = PLAIN_DAY.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
}

export function databaseDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function dayOfDatabaseDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
