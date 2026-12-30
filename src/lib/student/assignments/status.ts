import { localDate } from "@/lib/time";

export type AssignmentStatus = "overdue" | "due-today" | "due-soon" | "upcoming";

const DUE_SOON_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export function isDueToday(dueAt: Date, now: Date, timeZone: string): boolean {
  return localDate(dueAt, timeZone) === localDate(now, timeZone);
}

export function assignmentStatus(dueAt: Date, now: Date, timeZone: string): AssignmentStatus {
  if (dueAt.getTime() < now.getTime()) return "overdue";
  if (isDueToday(dueAt, now, timeZone)) return "due-today";
  if (dueAt.getTime() - now.getTime() <= DUE_SOON_WINDOW_MS) return "due-soon";
  return "upcoming";
}
