import { formatLongDate, localHour } from "@/lib/time";

export function greeting(now: Date, timeZone: string, name: string | null): string {
  const hour = localHour(now, timeZone);
  const part = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const trimmed = name?.trim();
  return trimmed ? `Good ${part}, ${trimmed}` : `Good ${part}`;
}

export function formatHeaderDate(now: Date, timeZone: string, termLabel: string | null): string {
  const date = formatLongDate(now, timeZone);
  const term = termLabel?.trim();
  return term ? `${date} · ${term}` : date;
}
