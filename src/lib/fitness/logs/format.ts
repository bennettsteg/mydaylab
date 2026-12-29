import { formatDueDay } from "@/lib/time";

/**
 * "Tue, Dec 29": a Workout Log's stored local date. It is a plain day with no instant behind it,
 * so it is read at UTC midnight in UTC, which can't shift it to a neighbouring day.
 */
export function formatLogDay(date: string): string {
  return formatDueDay(new Date(`${date}T00:00:00Z`), "UTC");
}

export function setCountLabel(count: number): string {
  if (count === 0) return "No sets yet";
  return `${count} ${count === 1 ? "set" : "sets"}`;
}
