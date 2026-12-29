import type { PreviousSet } from "./prefill";
import type { SetInput } from "./validation";

/**
 * The Set rows of one Exercise on the logging screen. A row is either a saved Set (ticked,
 * carrying its `setId`) or a draft that exists only in the browser: drafts are never stored, so
 * values nobody performed can't reach the history. Pure, so the rules are tested without a UI.
 */

export interface SetRow {
  /** Stable across renders: the Set's id once saved, otherwise a client-made key. */
  key: string;
  /** The saved Set this row is, or null for an unticked draft. */
  setId: string | null;
  /** What the fields hold, as typed. */
  weight: string;
  reps: string;
}

/** A saved Set as the server hands it over. */
export interface SavedSet {
  id: string;
  weight: number;
  reps: number;
}

/**
 * The rows to show when a Log is opened: its saved Sets, ticked, then an unticked draft for each
 * Set of last time (`previous`) beyond the ones already saved, carrying last time's weight and
 * reps. Drafts are never stored, so they come back from `previous` on every open. A first-time
 * Exercise (nothing saved, nothing previous) gets a single empty draft row. `newKey` makes a
 * key for each draft.
 */
export function initialRows(
  sets: SavedSet[],
  previous: PreviousSet[],
  newKey: () => string,
): SetRow[] {
  const saved: SetRow[] = sets.map((set) => ({
    key: set.id,
    setId: set.id,
    weight: String(set.weight),
    reps: String(set.reps),
  }));
  const drafts: SetRow[] = previous.slice(sets.length).map((set) => ({
    key: newKey(),
    setId: null,
    weight: String(set.weight),
    reps: String(set.reps),
  }));
  const rows = [...saved, ...drafts];
  return rows.length > 0 ? rows : [{ key: newKey(), setId: null, weight: "", reps: "" }];
}

/** A new unticked draft after the last row, starting from its values (editing beats retyping). */
export function addRow(rows: SetRow[], newKey: string): SetRow[] {
  const last = rows[rows.length - 1];
  return [
    ...rows,
    { key: newKey, setId: null, weight: last?.weight ?? "", reps: last?.reps ?? "" },
  ];
}

export function removeRow(rows: SetRow[], key: string): SetRow[] {
  return rows.filter((row) => row.key !== key);
}

/** What ticking the row at `index` saves. */
export function rowToSetInput(row: SetRow, index: number): SetInput {
  return { weight: row.weight, reps: row.reps, position: index };
}

export function tickedCount(rows: SetRow[]): number {
  return rows.filter((row) => row.setId !== null).length;
}
