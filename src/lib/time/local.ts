import { zonedFormatter } from "./formatters";

export function localDate(instant: Date, timeZone: string): string {
  return zonedFormatter("en-CA", timeZone, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

export function localTimeOfDay(instant: Date, timeZone: string): string {
  return zonedFormatter("en-GB", timeZone, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(instant);
}

export function localHour(instant: Date, timeZone: string): number {
  return Number(
    zonedFormatter("en-US", timeZone, { hour: "numeric", hourCycle: "h23" }).format(instant),
  );
}

export function formatDueDay(dueAt: Date, timeZone: string): string {
  return zonedFormatter("en-US", timeZone, {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(dueAt);
}

export function formatDueTime(dueAt: Date, timeZone: string): string {
  return zonedFormatter("en-US", timeZone, { hour: "numeric", minute: "2-digit" }).format(dueAt);
}

export function formatLongDate(instant: Date, timeZone: string): string {
  return zonedFormatter("en-US", timeZone, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(instant);
}
