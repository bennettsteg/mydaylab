import { localDate, monthOfDay, type YearMonth } from "@/lib/time";

export function monthOf(instant: Date, timeZone: string): YearMonth {
  return monthOfDay(localDate(instant, timeZone));
}

export function groupByDueDay<T extends { dueAt: Date }>(
  assignments: T[],
  timeZone: string,
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  const sorted = [...assignments].sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
  for (const assignment of sorted) {
    const key = localDate(assignment.dueAt, timeZone);
    const group = groups.get(key);
    if (group) group.push(assignment);
    else groups.set(key, [assignment]);
  }
  return groups;
}
