/**
 * Prefill: what the Set rows of an Exercise start from when it is in a Workout Log. For each
 * Exercise it is the Sets of that Exercise in the Account's most recent Workout Log that has Sets
 * for it, whatever Workout (or none) that Log came from. The rows are only drafts in the
 * browser; nothing here is stored. Pure, so the choice is tested without a database.
 */

/** A Workout Log that has at least one Set of an Exercise. */
export interface PrefillCandidate {
  exerciseId: string;
  logId: string;
  /** The day the Log is dated, `YYYY-MM-DD`. */
  localDate: string;
  createdAt: Date;
}

/** One Set of last time, in the Exercise's unit. */
export interface PreviousSet {
  weight: number;
  reps: number;
}

/** True when `a` is the more recent Log: the later day, then the later creation time. */
function isMoreRecent(a: PrefillCandidate, b: PrefillCandidate): boolean {
  if (a.localDate !== b.localDate) return a.localDate > b.localDate;
  const byCreation = a.createdAt.getTime() - b.createdAt.getTime();
  if (byCreation !== 0) return byCreation > 0;
  return a.logId > b.logId; // only so the answer never depends on the order of the input
}

/** For each Exercise, the id of its most recent Log. An Exercise with no candidate has no entry. */
export function latestLogPerExercise(candidates: PrefillCandidate[]): Map<string, string> {
  const best = new Map<string, PrefillCandidate>();
  for (const candidate of candidates) {
    const current = best.get(candidate.exerciseId);
    if (!current || isMoreRecent(candidate, current)) best.set(candidate.exerciseId, candidate);
  }
  return new Map([...best].map(([exerciseId, candidate]) => [exerciseId, candidate.logId]));
}

/** The Previous column: "50 × 10", or a dash when there was no last time. */
export function formatPrevious(previous: PreviousSet | undefined): string {
  return previous ? `${previous.weight} × ${previous.reps}` : "—";
}
