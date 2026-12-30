import type { ExerciseUnit } from "@/lib/fitness/exercises/validation";
import { utcMidnightOf } from "@/lib/fitness/plainDay";

export function formatWeight(weight: number, unit: ExerciseUnit): string {
  return `${weight} ${unit === "KG" ? "kg" : "lb"}`;
}

export function formatChange(change: number, unit: ExerciseUnit): string {
  return `${change > 0 ? "+" : ""}${formatWeight(change, unit)}`;
}

const axisFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function formatAxisDay(day: string, withYear: boolean): string {
  const label = axisFormatter.format(utcMidnightOf(day));
  return withYear ? `${label} ’${day.slice(2, 4)}` : label;
}
