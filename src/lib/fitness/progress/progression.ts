/**
 * Progression: how the weight on one Exercise has changed. Pure; the read in `store.ts` feeds it
 * the Exercise's ticked Sets.
 *
 * One point per Workout Log that has Sets of the Exercise. Its value is the heaviest Set weight in
 * that Log, and the reps of that Set ride along for the tooltip (the most reps when several Sets
 * tie on weight). Points run by Log date, then Log creation time, so two sessions on one day keep
 * the order they were done in. The starting weight is just the first point.
 */

export interface ProgressionSet {
  id: string;
  logId: string;
  /** The Log's local day, `YYYY-MM-DD`. */
  logDate: string;
  logCreatedAt: Date;
  /** In the Exercise's own unit, as entered. */
  weight: number;
  reps: number;
}

export interface ProgressionPoint {
  logId: string;
  date: string;
  weight: number;
  reps: number;
}

export interface ProgressionSummary {
  start: number;
  current: number;
  /** current - start; negative when the latest session was lighter. */
  change: number;
  /** The heaviest weight ever logged. */
  best: number;
}

export interface Progression {
  points: ProgressionPoint[];
  /** Null when there are no points. */
  summary: ProgressionSummary | null;
}

/** Weights have at most two decimals; rounding keeps 52.6 - 52.3 from showing as 0.2999999. */
const round2 = (value: number) => Math.round(value * 100) / 100;

export function buildProgression(sets: ProgressionSet[]): Progression {
  const logs = new Map<string, { date: string; createdAt: number; weight: number; reps: number }>();
  for (const set of sets) {
    const top = logs.get(set.logId);
    if (
      !top ||
      set.weight > top.weight ||
      (set.weight === top.weight && set.reps > top.reps)
    ) {
      logs.set(set.logId, {
        date: set.logDate,
        createdAt: set.logCreatedAt.getTime(),
        weight: set.weight,
        reps: set.reps,
      });
    }
  }

  const points = [...logs.entries()]
    .sort(
      ([idA, a], [idB, b]) =>
        a.date.localeCompare(b.date) || a.createdAt - b.createdAt || idA.localeCompare(idB),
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
