import type { LocalDate } from "@/lib/time";

export function formatPercent(value: number | null, digits = 0): string {
  if (value === null) return "—";
  const factor = 10 ** digits;
  return `${Math.round(value * factor) / factor}%`;
}

export function formatUpToTwoDecimals(value: number): string {
  return String(Math.round(value * 100) / 100);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatEntryDate(day: LocalDate): string {
  const [year, month, dayOfMonth] = day.split("-").map(Number);
  return `${MONTHS[month - 1]} ${dayOfMonth}, ${year}`;
}
