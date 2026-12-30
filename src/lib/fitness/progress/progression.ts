import { compareLocalDates, type LocalDate } from "@/lib/time";

import { round2 } from "./rounding";

export interface ProgressionSet {
  id: string;
  logId: string;
  logDate: LocalDate;
  logCreatedAt: Date;
  weight: number;
  reps: number;
}

export interface ProgressionPoint {
  logId: string;
  date: LocalDate;
  weight: number;
  reps: number;
}

export interface ProgressionSummary {
  start: number;
  current: number;
  change: number;
  best: number;
}

export interface Progression {
  points: ProgressionPoint[];
  summary: ProgressionSummary | null;
}

interface HeaviestSet {
  date: LocalDate;
  createdAt: number;
  weight: number;
  reps: number;
}

function heaviestSetPerLog(sets: ProgressionSet[]): Map<string, HeaviestSet> {
  const heaviest = new Map<string, HeaviestSet>();
  for (const set of sets) {
    const top = heaviest.get(set.logId);
    if (
      !top ||
      set.weight > top.weight ||
      (set.weight === top.weight && set.reps > top.reps)
    ) {
      heaviest.set(set.logId, {
        date: set.logDate,
        createdAt: set.logCreatedAt.getTime(),
        weight: set.weight,
        reps: set.reps,
      });
    }
  }
  return heaviest;
}

export function buildProgression(sets: ProgressionSet[]): Progression {
  const points = [...heaviestSetPerLog(sets).entries()]
    .sort(
      ([idA, a], [idB, b]) =>
        compareLocalDates(a.date, b.date) || a.createdAt - b.createdAt || idA.localeCompare(idB),
    )
    .map(([logId, top]) => ({ logId, date: top.date, weight: top.weight, reps: top.reps }));

  if (points.length === 0) return { points, summary: null };

  const start = points[0].weight;
  const current = points[points.length - 1].weight;
  return {
    points,
    summary: {
      start,
      current,
      change: round2(current - start),
      best: Math.max(...points.map((point) => point.weight)),
    },
  };
}
