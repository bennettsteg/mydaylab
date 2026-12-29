"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardList, Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { ExerciseRow } from "@/lib/fitness/exercises/store";
import type { WorkoutRow } from "@/lib/fitness/workouts/store";
import { deleteWorkout } from "@/server-actions/fitness/workout-actions";

import { WorkoutFormDialog } from "./WorkoutFormDialog";

function WorkoutItem({
  workout,
  onEdit,
  onDelete,
}: {
  workout: WorkoutRow;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{workout.name}</p>
        {workout.exercises.length === 0 ? (
          <p className="text-sm text-muted-foreground">No exercises yet</p>
        ) : (
          <ol className="mt-1 list-inside list-decimal text-sm text-muted-foreground">
            {workout.exercises.map((exercise) => (
              <li key={exercise.id} className="truncate">
                {exercise.name}
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Edit ${workout.name}`}
          onClick={onEdit}
        >
          <Pencil />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Delete ${workout.name}`}
          onClick={onDelete}
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}

export function WorkoutsView({
  workouts,
  exercises,
}: {
  workouts: WorkoutRow[];
  /** The account's active Exercises: what a Workout can list. */
  exercises: ExerciseRow[];
}) {
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<WorkoutRow | null>(null);
  const [deleting, setDeleting] = useState<WorkoutRow | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openAdd() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(workout: WorkoutRow) {
    setEditing(workout);
    setFormOpen(true);
  }

  async function confirmDelete() {
    if (!deleting) return;
    setPending(true);
    setError(null);
    try {
      const result = await deleteWorkout(deleting.id);
      if (!result.ok) setError(result.error);
      router.refresh(); // whether this worked or the Workout was already gone
      setDeleting(null);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Workouts</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {workouts.length} {workouts.length === 1 ? "workout" : "workouts"}
          </p>
        </div>
        <Button type="button" onClick={openAdd}>
          <Plus data-icon="inline-start" />
          Add workout
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {workouts.length === 0 ? (
        <section className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <ClipboardList className="size-6" />
          </span>
          {exercises.length === 0 ? (
            <p className="max-w-sm text-sm text-muted-foreground">
              No workouts yet. Start by creating some{" "}
              <Link href="/fitness/exercises" className="text-primary underline underline-offset-2">
                exercises
              </Link>
              , then build a workout like Push day from them.
            </p>
          ) : (
            <p className="max-w-sm text-sm text-muted-foreground">
              No workouts yet. Add your first one, like Push day, from your exercises.
            </p>
          )}
        </section>
      ) : (
        <ul className="flex flex-col gap-2">
          {workouts.map((workout) => (
            <WorkoutItem
              key={workout.id}
              workout={workout}
              onEdit={() => openEdit(workout)}
              onDelete={() => setDeleting(workout)}
            />
          ))}
        </ul>
      )}

      <WorkoutFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        workout={editing}
        exercises={exercises}
        onSaved={() => router.refresh()}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "workout"}?`}
        description="This deletes the workout. Workout logs you have already recorded are not changed."
        confirmLabel="Delete workout"
        cancelLabel="Cancel"
        pending={pending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
