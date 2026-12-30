declare const timeOfDayBrand: unique symbol;

export type TimeOfDay = string & { readonly [timeOfDayBrand]: true };

const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;

const MINUTES_PER_HOUR = 60;

export function parseTimeOfDay(value: unknown): TimeOfDay | null {
  return typeof value === "string" && TIME_OF_DAY.test(value) ? (value as TimeOfDay) : null;
}

export function asTimeOfDay(value: string): TimeOfDay {
  return value as TimeOfDay;
}

export const MIDNIGHT = asTimeOfDay("00:00");

export function minutesSinceMidnight(time: TimeOfDay): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

export function compareTimesOfDay(a: TimeOfDay, b: TimeOfDay): number {
  return minutesSinceMidnight(a) - minutesSinceMidnight(b);
}

export function hasReachedTimeOfDay(now: TimeOfDay, target: TimeOfDay): boolean {
  return compareTimesOfDay(now, target) >= 0;
}
