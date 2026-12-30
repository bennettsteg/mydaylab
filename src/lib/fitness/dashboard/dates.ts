import { dayNumber, type LocalDate } from "@/lib/time";

export function daysSince(day: LocalDate, today: LocalDate): number {
  return dayNumber(today) - dayNumber(day);
}

export function daysAgoLabel(days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}
