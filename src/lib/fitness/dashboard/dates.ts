import { dayNumber } from "@/lib/time";

export function daysSince(day: string, today: string): number {
  return dayNumber(today) - dayNumber(day);
}

export function daysAgoLabel(days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}
