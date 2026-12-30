import { compareLocalDates, type LocalDate } from "@/lib/time";

export interface PrefillCandidate {
  exerciseId: string;
  logId: string;
  localDate: LocalDate;
  createdAt: Date;
}

export interface PreviousSet {
  weight: number;
  reps: number;
}

function isMoreRecent(a: PrefillCandidate, b: PrefillCandidate): boolean {
  const byDay = compareLocalDates(a.localDate, b.localDate);
  if (byDay !== 0) return byDay > 0;
  const byCreation = a.createdAt.getTime() - b.createdAt.getTime();
  if (byCreation !== 0) return byCreation > 0;
  return a.logId > b.logId;
}

export function latestLogPerExercise(candidates: PrefillCandidate[]): Map<string, string> {
  const best = new Map<string, PrefillCandidate>();
  for (const candidate of candidates) {
    const current = best.get(candidate.exerciseId);
    if (!current || isMoreRecent(candidate, current)) best.set(candidate.exerciseId, candidate);
  }
  return new Map([...best].map(([exerciseId, candidate]) => [exerciseId, candidate.logId]));
}

export function formatPrevious(previous: PreviousSet | undefined): string {
  return previous ? `${previous.weight} × ${previous.reps}` : "—";
}
