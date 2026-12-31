import type { PreviousSet } from "./prefill";
import type { SetInput } from "./validation";

export interface SetRow {
  key: string;
  setId: string | null;
  weight: string;
  reps: string;
}

export interface SavedSet {
  id: string;
  weight: number;
  reps: number;
}

let draftRowsMade = 0;

/** A key for a row with no saved Set yet. One counter for the whole page, so keys never repeat. */
export const newDraftRowKey = () => `draft-${++draftRowsMade}`;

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

export function rowToSetInput(row: SetRow, index: number): SetInput {
  return { weight: row.weight, reps: row.reps, position: index };
}

export function tickedCount(rows: SetRow[]): number {
  return rows.filter((row) => row.setId !== null).length;
}
