"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { PreviousSet } from "@/lib/fitness/logs/prefill";
import {
  addRow,
  initialRows,
  removeRow,
  rowToSetInput,
  tickedCount,
  type SetRow,
} from "@/lib/fitness/logs/rows";
import type { LogExerciseDetail } from "@/lib/fitness/logs/store";
import { parseSetInput } from "@/lib/fitness/logs/validation";
import { unitLabel } from "@/lib/fitness/exercises/validation";
import { deleteSet, saveSet } from "@/server-actions/fitness/log-actions";

import { SET_GRID, SetRowView } from "./SetRowView";

interface ExerciseCardProps {
  logId: string;
  exercise: LogExerciseDetail;
  /** Last time's Sets of this Exercise: the Previous column and the draft rows start from them. */
  previous: PreviousSet[];
  onRemoveExercise: () => void;
}

// Keys for rows that exist only in the browser; they never leave it.
let draftCount = 0;
const newKey = () => `draft-${++draftCount}`;

const headerClass = "text-center text-xs font-medium uppercase text-muted-foreground";

/**
 * One Exercise of the Log as a card of Set rows. Rows are drafts held here in the browser; only
 * a ticked row is a Set on the server, so ticking saves it and unticking deletes it. The card
 * keeps its own rows: the screen above never needs to know them.
 */
export function ExerciseCard({ logId, exercise, previous, onRemoveExercise }: ExerciseCardProps) {
  const [rows, setRows] = useState<SetRow[]>(() => initialRows(exercise.sets, previous, newKey));
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const setError = (key: string, message: string | null) =>
    setErrors((current) => {
      const next = { ...current };
      if (message === null) delete next[key];
      else next[key] = message;
      return next;
    });

  const update = (key: string, patch: Partial<SetRow>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  async function toggle(row: SetRow, index: number) {
    setError(row.key, null);
    if (row.setId === null) {
      const input = rowToSetInput(row, index);
      const parsed = parseSetInput(input);
      if (!parsed.ok) {
        setError(row.key, parsed.error);
        return;
      }
      setBusyKey(row.key);
      try {
        const result = await saveSet(logId, exercise.exerciseId, input);
        if (!result.ok) setError(row.key, result.error);
        else update(row.key, { setId: result.setId });
      } finally {
        setBusyKey(null);
      }
      return;
    }

    setBusyKey(row.key);
    try {
      const result = await deleteSet(row.setId);
      if (!result.ok) setError(row.key, result.error);
      else update(row.key, { setId: null });
    } finally {
      setBusyKey(null);
    }
  }

  async function remove(row: SetRow) {
    setError(row.key, null);
    if (row.setId !== null) {
      setBusyKey(row.key);
      try {
        const result = await deleteSet(row.setId);
        if (!result.ok) {
          setError(row.key, result.error);
          return;
        }
      } finally {
        setBusyKey(null);
      }
    }
    setRows((current) => removeRow(current, row.key));
  }

  const done = tickedCount(rows);

  return (
    <section
      aria-label={exercise.name}
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">{exercise.name}</h2>
          <p className="text-xs text-muted-foreground">
            {unitLabel(exercise.unit)} · {done} of {rows.length} done
          </p>
        </div>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={`Remove ${exercise.name} from this workout log`}
          onClick={onRemoveExercise}
        >
          <Trash2 />
        </Button>
      </div>

      <div className={SET_GRID} aria-hidden>
        <span className={headerClass}>Set</span>
        <span className={headerClass}>Previous</span>
        <span className={headerClass}>{unitLabel(exercise.unit)}</span>
        <span className={headerClass}>Reps</span>
        <span />
        <span />
      </div>

      <ul className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <SetRowView
            key={row.key}
            row={row}
            index={index}
            previous={previous[index]}
            busy={busyKey === row.key}
            error={errors[row.key] ?? null}
            onChange={(patch) => update(row.key, patch)}
            onToggle={() => toggle(row, index)}
            onRemove={() => remove(row)}
          />
        ))}
      </ul>

      <Button type="button" variant="secondary" onClick={() => setRows((r) => addRow(r, newKey()))}>
        <Plus data-icon="inline-start" />
        Add set
      </Button>
    </section>
  );
}
