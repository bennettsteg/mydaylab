import { utcMidnightOf } from "@/lib/fitness/plainDay";
import { formatDueDay } from "@/lib/time";

export function formatLogDay(date: string): string {
  return formatDueDay(utcMidnightOf(date), "UTC");
}

export function setCountLabel(count: number): string {
  if (count === 0) return "No sets yet";
  return `${count} ${count === 1 ? "set" : "sets"}`;
}
