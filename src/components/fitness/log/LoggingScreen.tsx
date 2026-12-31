"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { ActionResult } from "@/lib/actionResult";
import type { ExerciseRow } from "@/lib/fitness/exercises/store";
import { formatLogDay } from "@/lib/fitness/logs/format";
import type { PreviousSet } from "@/lib/fitness/logs/prefill";
import { initialRows, newDraftRowKey, tickedCount, type SetRow } from "@/lib/fitness/logs/rows";
import type { LogDetail, LogExerciseDetail } from "@/lib/fitness/logs/store";
import {
  addExerciseToLog,
  deleteLog,
  removeExerciseFromLog,
} from "@/server-actions/fitness/log-actions";

import { AddExerciseDialog } from "./AddExerciseDialog";
import { ExerciseCard } from "./ExerciseCard";
import { LogHeader } from "./LogHeader";
import { PinnedAddBar } from "./PinnedAddBar";

interface LoggingScreenProps {
  log: LogDetail;
  exercises: ExerciseRow[];
  initialPrevious: Record<string, PreviousSet[]>;
}

/** One Exercise in the Log with everything the screen shows for it. The rows live here, not in the
 * card, so the header can total them. */
interface Entry {
  exercise: LogExerciseDetail;
  previous: PreviousSet[];
  rows: SetRow[];
}

const openEntry = (exercise: LogExerciseDetail, previous: PreviousSet[]): Entry => ({
  exercise,
  previous,
  rows: initialRows(exercise.sets, previous, newDraftRowKey),
});

export function LoggingScreen({ log, exercises, initialPrevious }: LoggingScreenProps) {
  const router = useRouter();
  const [entries, setEntries] = useState<Entry[]>(() =>
    log.exercises.map((exercise) => openEntry(exercise, initialPrevious[exercise.exerciseId] ?? [])),
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inLogIds = new Set(entries.map((entry) => entry.exercise.exerciseId));
  const choices = exercises.filter((exercise) => !inLogIds.has(exercise.id));
  const total = entries.reduce((sum, entry) => sum + entry.rows.length, 0);
  const ticked = entries.reduce((sum, entry) => sum + tickedCount(entry.rows), 0);

  const changeRows = (exerciseId: string, update: (rows: SetRow[]) => SetRow[]) =>
    setEntries((current) =>
      current.map((entry) =>
        entry.exercise.exerciseId === exerciseId
          ? { ...entry, rows: update(entry.rows) }
          : entry,
      ),
    );

  async function addExercise(exercise: ExerciseRow) {
    setAdding(true);
    setPickerError(null);
    try {
      const result = await addExerciseToLog(log.id, exercise.id);
      if (!result.ok) {
        setPickerError(result.error);
        return;
      }
      const added: LogExerciseDetail = {
        exerciseId: exercise.id,
        name: exercise.name,
        unit: exercise.unit,
        archived: false,
        sets: [],
      };
      setEntries((current) => [...current, openEntry(added, result.previous)]);
      setPickerOpen(false);
    } finally {
      setAdding(false);
    }
  }

  async function removeExercise(exerciseId: string) {
    setError(null);
    const result = await removeExerciseFromLog(log.id, exerciseId);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setEntries((current) => current.filter((entry) => entry.exercise.exerciseId !== exerciseId));
  }

  async function removeLog(): Promise<ActionResult> {
    const result = await deleteLog(log.id);
    if (result.ok) router.push("/fitness/log");
    return result;
  }

  return (
    // data-focus-screen: on a phone the Fitness layout hides its tab bar and drops its padding
    // for this screen, which draws its own header and bottom bar edge to edge.
    <div data-focus-screen className="group/log flex min-w-0 flex-1 flex-col md:gap-4">
      <LogHeader
        title={log.workoutName ?? "Workout"}
        day={formatLogDay(log.date)}
        ticked={ticked}
        total={total}
        onDelete={() => setConfirmDelete(true)}
      />

      <div className="flex flex-1 flex-col gap-4 px-4 py-4 md:p-0">
        {error && <p className="text-sm text-destructive">{error}</p>}

        {entries.length === 0 && (
          <p className="rounded-xl border border-dashed border-border bg-card px-6 py-8 text-center text-sm text-muted-foreground">
            Nothing in this workout log yet. Add your first exercise.
          </p>
        )}

        {entries.map(({ exercise, previous, rows }) => (
          <ExerciseCard
            key={exercise.exerciseId}
            logId={log.id}
            exercise={exercise}
            previous={previous}
            rows={rows}
            onRowsChange={(update) => changeRows(exercise.exerciseId, update)}
            onRemoveExercise={() => removeExercise(exercise.exerciseId)}
          />
        ))}
      </div>

      <PinnedAddBar
        onAdd={() => {
          setPickerError(null);
          setPickerOpen(true);
        }}
      />

      <AddExerciseDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        choices={choices}
        noExercisesYet={exercises.length === 0}
        onPick={addExercise}
        error={pickerError}
        busy={adding}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this workout log?"
        description="Its exercises and every set you ticked are deleted. This cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={removeLog}
      />
    </div>
  );
}
