import type { ExerciseUnit } from "@/lib/fitness/exercises/validation";

/** "52.5 kg": a weight in its Exercise's own unit. Weights have at most two decimals. */
export function formatWeight(weight: number, unit: ExerciseUnit): string {
  return `${weight} ${unit === "KG" ? "kg" : "lb"}`;
}

/** "+5 kg", "-2.5 lb", "0 kg". */
export function formatChange(change: number, unit: ExerciseUnit): string {
  return `${change > 0 ? "+" : ""}${formatWeight(change, unit)}`;
}

const axisFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/**
 * "Dec 29": a date-axis label for a stored local day (a plain day, read at UTC midnight so no zone
 * can move it). `withYear` adds "’26", for data that spans more than one calendar year.
 */
export function formatAxisDay(day: string, withYear: boolean): string {
  const label = axisFormatter.format(new Date(`${day}T00:00:00Z`));
  return withYear ? `${label} ’${day.slice(2, 4)}` : label;
}
