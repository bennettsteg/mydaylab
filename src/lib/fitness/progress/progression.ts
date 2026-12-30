export interface ProgressionSet {
  id: string;
  logId: string;
  logDate: string;
  logCreatedAt: Date;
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
  change: number;
  best: number;
}

export interface Progression {
  points: ProgressionPoint[];
  summary: ProgressionSummary | null;
}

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
