export interface PrefillCandidate {
  exerciseId: string;
  logId: string;
  localDate: string;
  createdAt: Date;
}

export interface PreviousSet {
  weight: number;
  reps: number;
}

function isMoreRecent(a: PrefillCandidate, b: PrefillCandidate): boolean {
  if (a.localDate !== b.localDate) return a.localDate > b.localDate;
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
