"use client";

import { useEffect, useState } from "react";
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
  previous: PreviousSet[];
  onRemoveExercise: () => void;
  /** Reports the ticked and total set rows, so the screen can show whole-workout progress. */
  onCounts: (exerciseId: string, ticked: number, total: number) => void;
}

let draftRowsMade = 0;
const newDraftRowKey = () => `draft-${++draftRowsMade}`;

const headerClass = "text-center text-xs font-medium uppercase text-muted-foreground";

export function ExerciseCard({
  logId,
  exercise,
  previous,
  onRemoveExercise,
  onCounts,
}: ExerciseCardProps) {
  const [rows, setRows] = useState<SetRow[]>(() =>
    initialRows(exercise.sets, previous, newDraftRowKey),
  );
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

  async function toggleSaved(row: SetRow, index: number) {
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
  const total = rows.length;

  useEffect(() => {
    onCounts(exercise.exerciseId, done, total);
  }, [exercise.exerciseId, done, total, onCounts]);

  return (
    <section
      aria-label={exercise.name}
      className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 sm:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-bold">{exercise.name}</h2>
          <p className="text-xs text-muted-foreground">
            {unitLabel(exercise.unit)} · {done} of {total} done
          </p>
        </div>
        <Button
          type="button"
          size="icon-lg"
          variant="ghost"
          className="size-11"
          aria-label={`Remove ${exercise.name} from this workout log`}
          onClick={onRemoveExercise}
        >
          <Trash2 />
        </Button>
      </div>

      <div className={SET_GRID} aria-hidden>
        <span className={headerClass}>Set</span>
        <span className={headerClass}>
          <span className="min-[360px]:hidden">Prev</span>
          <span className="max-[359px]:hidden">Previous</span>
        </span>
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
            onToggle={() => toggleSaved(row, index)}
            onRemove={() => remove(row)}
          />
        ))}
      </ul>

      <Button
        type="button"
        variant="ghost"
        className="h-11 text-sm font-semibold text-highlight"
        onClick={() => setRows((r) => addRow(r, newDraftRowKey()))}
      >
        <Plus data-icon="inline-start" />
        Add set
      </Button>
    </section>
  );
}
