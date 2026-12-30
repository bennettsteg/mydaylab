import { groupBy } from "@/lib/groupBy";
import { type LocalDate, localDate, monthOfDay, type YearMonth } from "@/lib/time";

export function monthOf(instant: Date, timeZone: string): YearMonth {
  return monthOfDay(localDate(instant, timeZone));
}

export function groupByDueDay<T extends { dueAt: Date }>(
  assignments: T[],
  timeZone: string,
): Map<LocalDate, T[]> {
  const sorted = [...assignments].sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
  return groupBy(sorted, (assignment) => localDate(assignment.dueAt, timeZone));
}
