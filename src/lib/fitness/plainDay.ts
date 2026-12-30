const MS_PER_DAY = 86_400_000;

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
