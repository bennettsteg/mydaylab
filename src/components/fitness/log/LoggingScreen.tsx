"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { ActionResult } from "@/lib/actionResult";
import type { ExerciseRow } from "@/lib/fitness/exercises/store";
import { formatLogDay } from "@/lib/fitness/logs/format";
import type { PreviousSet } from "@/lib/fitness/logs/prefill";
import type { LogDetail, LogExerciseDetail } from "@/lib/fitness/logs/store";
import {
  addExerciseToLog,
  deleteLog,
  removeExerciseFromLog,
} from "@/server-actions/fitness/log-actions";

import { AddExerciseDialog } from "./AddExerciseDialog";
import { ExerciseCard } from "./ExerciseCard";

interface LoggingScreenProps {
  log: LogDetail;
  exercises: ExerciseRow[];
  initialPrevious: Record<string, PreviousSet[]>;
}

export function LoggingScreen({ log, exercises, initialPrevious }: LoggingScreenProps) {
  const router = useRouter();
  const [inLog, setInLog] = useState<LogExerciseDetail[]>(log.exercises);
  const [previous, setPrevious] = useState<Record<string, PreviousSet[]>>(initialPrevious);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, { ticked: number; total: number }>>({});

  const reportCounts = useCallback((exerciseId: string, ticked: number, total: number) => {
    setCounts((current) => {
      const known = current[exerciseId];
      if (known && known.ticked === ticked && known.total === total) return current;
      return { ...current, [exerciseId]: { ticked, total } };
    });
  }, []);

  const inLogIds = new Set(inLog.map((e) => e.exerciseId));
  const choices = exercises.filter((exercise) => !inLogIds.has(exercise.id));

  let ticked = 0;
  let total = 0;
  for (const exercise of inLog) {
    ticked += counts[exercise.exerciseId]?.ticked ?? 0;
    total += counts[exercise.exerciseId]?.total ?? 0;
  }

  async function addExercise(exercise: ExerciseRow) {
    setAdding(true);
    setPickerError(null);
    try {
      const result = await addExerciseToLog(log.id, exercise.id);
      if (!result.ok) {
        setPickerError(result.error);
        return;
      }
      setPrevious((current) => ({ ...current, [exercise.id]: result.previous }));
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

  async function removeLog(): Promise<ActionResult> {
    const result = await deleteLog(log.id);
    if (result.ok) router.push("/fitness/log");
    return result;
  }

  return (
    <div className="group/log flex min-w-0 flex-1 flex-col gap-4">
      <header className="sticky top-[env(safe-area-inset-top)] z-20 -mx-4 -mt-6 flex items-center gap-1 border-b border-border bg-background px-2 py-2 md:static md:mx-0 md:mt-0 md:border-0 md:bg-transparent md:p-0">
        <Link
          href="/fitness/log"
          aria-label="Back to the log"
          className={buttonVariants({ variant: "ghost", size: "icon-lg", className: "size-11" })}
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1 text-center md:text-left">
          <h1 className="truncate text-lg font-bold md:text-3xl">{log.workoutName ?? "Workout"}</h1>
          <p className="text-xs text-muted-foreground md:mt-1 md:text-sm">
            {formatLogDay(log.date)}
            {total > 0 && ` · ${ticked} of ${total} sets done`}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className="size-11"
          aria-label="Delete this workout log"
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2 />
        </Button>
      </header>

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
          onCounts={reportCounts}
        />
      ))}

      <div className="fixed inset-x-0 bottom-0 z-30 group-has-[input:not([readonly]):focus]/log:max-md:hidden border-t border-border bg-background px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] md:static md:z-auto md:border-0 md:bg-transparent md:p-0">
        <Button
          type="button"
          size="lg"
          className="h-14 w-full text-base md:h-9 md:text-sm"
          onClick={() => {
            setPickerError(null);
            setPickerOpen(true);
          }}
        >
          <Plus data-icon="inline-start" />
          Add exercise
        </Button>
      </div>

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
