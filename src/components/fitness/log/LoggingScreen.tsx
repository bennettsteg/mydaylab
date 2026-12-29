"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { ExerciseRow } from "@/lib/fitness/exercises/store";
import { formatLogDay } from "@/lib/fitness/logs/format";
import type { PreviousSet } from "@/lib/fitness/logs/prefill";
import type { LogDetail, LogExerciseDetail } from "@/lib/fitness/logs/store";
import {
  addExerciseToLog,
  deleteLog,
  getPreviousSets,
  removeExerciseFromLog,
} from "@/server-actions/fitness/log-actions";

import { AddExerciseDialog } from "./AddExerciseDialog";
import { ExerciseCard } from "./ExerciseCard";

interface LoggingScreenProps {
  log: LogDetail;
  /** The Account's active Exercises, for the picker. */
  exercises: ExerciseRow[];
  /** Last time's Sets of each Exercise in the Log, from the Account's most recent Log of it. */
  initialPrevious: Record<string, PreviousSet[]>;
}

/**
 * The logging screen for one Workout Log: a card per Exercise with its Set rows, "Add exercise",
 * and delete. It opens from the server's copy of the Log (so a reload or a phone lock resumes
 * with the same Exercises and ticked Sets) and from then on keeps its own state.
 */
export function LoggingScreen({ log, exercises, initialPrevious }: LoggingScreenProps) {
  const router = useRouter();
  const [inLog, setInLog] = useState<LogExerciseDetail[]>(log.exercises);
  const [previous, setPrevious] = useState<Record<string, PreviousSet[]>>(initialPrevious);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inLogIds = new Set(inLog.map((e) => e.exerciseId));
  const choices = exercises.filter((exercise) => !inLogIds.has(exercise.id));

  async function addExercise(exercise: ExerciseRow) {
    setAdding(true);
    setPickerError(null);
    try {
      const result = await addExerciseToLog(log.id, exercise.id);
      if (!result.ok) {
        setPickerError(result.error);
        return;
      }
      // The Previous column and draft rows are decided when a card first shows, so fetch them
      // before it does. Failing to is not worth refusing the Exercise: it just starts blank.
      const last = await getPreviousSets(log.id, exercise.id);
      setPrevious((current) => ({
        ...current,
        [exercise.id]: last.ok ? last.previous : [],
      }));
      setInLog((current) => [
        ...current,
        {
          exerciseId: exercise.id,
          name: exercise.name,
          unit: exercise.unit,
          archived: false,
          sets: [],
        },
      ]);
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
    setInLog((current) => current.filter((e) => e.exerciseId !== exerciseId));
  }

  async function removeLog() {
    setDeleting(true);
    try {
      const result = await deleteLog(log.id);
      if (!result.ok) {
        setError(result.error);
        setConfirmDelete(false);
        return;
      }
      router.push("/fitness/log");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <div>
        <Link
          href="/fitness/log"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Log
        </Link>
      </div>

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-3xl font-bold">{log.workoutName ?? "Workout"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{formatLogDay(log.date)}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Delete this workout log"
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2 />
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {inLog.length === 0 && (
        <p className="rounded-xl border border-dashed border-border bg-card px-6 py-8 text-center text-sm text-muted-foreground">
          Nothing in this workout log yet. Add your first exercise.
        </p>
      )}

      {inLog.map((exercise) => (
        <ExerciseCard
          key={exercise.exerciseId}
          logId={log.id}
          exercise={exercise}
          previous={previous[exercise.exerciseId] ?? []}
          onRemoveExercise={() => removeExercise(exercise.exerciseId)}
        />
      ))}

      <Button
        type="button"
        size="lg"
        onClick={() => {
          setPickerError(null);
          setPickerOpen(true);
        }}
      >
        <Plus data-icon="inline-start" />
        Add exercise
      </Button>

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
        pending={deleting}
        onConfirm={removeLog}
      />
    </div>
  );
}
