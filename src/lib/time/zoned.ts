import { cachedZonedFormatter } from "./formatters";
import type { LocalDate } from "./plainDay";
import type { TimeOfDay } from "./timeOfDay";

const DAY_MS = 24 * 60 * 60 * 1000;

function offsetAt(instant: number, timeZone: string): number {
  const parts: Record<string, number> = {};
  for (const part of cachedZonedFormatter("en-US", timeZone, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  }).formatToParts(instant)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  const wallAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return wallAsUtc - Math.floor(instant / 1000) * 1000;
}

function candidateInstants(wallAsUtc: number, timeZone: string): number[] {
  const offsetsWithinADay = new Set([
    offsetAt(wallAsUtc - DAY_MS, timeZone),
    offsetAt(wallAsUtc + DAY_MS, timeZone),
  ]);
  return [...offsetsWithinADay]
    .map((offset) => wallAsUtc - offset)
    .filter((candidate) => offsetAt(candidate, timeZone) === wallAsUtc - candidate)
    .sort((a, b) => a - b);
}

function resolveSpringForwardGap(wallAsUtc: number, timeZone: string): number {
  return wallAsUtc - offsetAt(wallAsUtc - DAY_MS, timeZone);
}

/**
 * The instant at which the clocks in `timeZone` read `day` (`YYYY-MM-DD`) and `time`
 * (`HH:mm`). Daylight saving is handled: a wall-clock time repeated by the autumn change
 * resolves to its first occurrence, and one skipped by the spring change resolves forward
 * by the length of the gap (02:30 becomes 03:30). Throws `RangeError` on a malformed day
 * or time.
 */
export function zonedTimeToInstant(day: LocalDate, time: TimeOfDay, timeZone: string): Date {
  const dayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dayMatch || !timeMatch) throw new RangeError(`Invalid local date/time: "${day}" "${time}"`);
  const [year, month, date] = dayMatch.slice(1).map(Number);
  const [hours, minutes] = timeMatch.slice(1).map(Number);
  if (hours > 23 || minutes > 59 || month < 1 || month > 12 || date < 1 || date > 31) {
    throw new RangeError(`Invalid local date/time: "${day}" "${time}"`);
  }

  const wallAsUtc = Date.UTC(year, month - 1, date, hours, minutes);
  return new Date(
    candidateInstants(wallAsUtc, timeZone).at(0) ?? resolveSpringForwardGap(wallAsUtc, timeZone),
  );
}
