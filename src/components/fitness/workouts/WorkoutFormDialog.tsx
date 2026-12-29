"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ExerciseRow } from "@/lib/fitness/exercises/store";
import { unitLabel } from "@/lib/fitness/exercises/validation";
import type { WorkoutRow } from "@/lib/fitness/workouts/store";
import { WORKOUT_NAME_MAX } from "@/lib/fitness/workouts/validation";
import { createWorkout, updateWorkout } from "@/server-actions/fitness/workout-actions";

interface WorkoutFormValues {
  name: string;
  /** The chosen Exercise ids, in order. */
  exerciseIds: string[];
}

const emptyValues: WorkoutFormValues = { name: "", exerciseIds: [] };

function toValues(workout: WorkoutRow | null): WorkoutFormValues {
  if (!workout) return emptyValues;
  return { name: workout.name, exerciseIds: workout.exercises.map((e) => e.id) };
}

interface WorkoutFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The Workout being edited, or null to add a new one. */
  workout: WorkoutRow | null;
  /** The account's active Exercises, which are all it can add. */
  exercises: ExerciseRow[];
  onSaved: () => void;
}

/** The one add/edit form for Workouts: a name and an ordered list of Exercises. */
export function WorkoutFormDialog({
  open,
  onOpenChange,
  workout,
  exercises,
  onSaved,
}: WorkoutFormDialogProps) {
  const [values, setValues] = useState<WorkoutFormValues>(emptyValues);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);

  // Reset local state each time the dialog goes from closed to open, picking up whichever
  // Workout (or none) it was opened for.
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setValues(toValues(workout));
      setError(null);
    }
  }

  const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const chosen = values.exerciseIds.flatMap((id) => {
    const exercise = byId.get(id);
    return exercise ? [exercise] : [];
  });
  const available = exercises.filter((exercise) => !values.exerciseIds.includes(exercise.id));

  function move(index: number, by: -1 | 1) {
    const ids = [...values.exerciseIds];
    const target = index + by;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setValues({ ...values, exerciseIds: ids });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.name.trim()) {
      setError("Enter a workout name.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const input = { name: values.name.trim(), exerciseIds: chosen.map((exercise) => exercise.id) };
      const result = workout ? await updateWorkout(workout.id, input) : await createWorkout(input);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSaved();
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{workout ? "Edit workout" : "Add workout"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="workout-name">Name</Label>
            <Input
              id="workout-name"
              required
              maxLength={WORKOUT_NAME_MAX}
              value={values.name}
              placeholder="e.g. Push day"
              onChange={(e) => setValues({ ...values, name: e.target.value })}
            />
          </div>

          <section className="space-y-2" aria-labelledby="workout-exercises-label">
            <h3 id="workout-exercises-label" className="text-sm font-medium">
              Exercises, in order
            </h3>
            {chosen.length === 0 ? (
              <p className="text-sm text-muted-foreground">No exercises yet. Add some below.</p>
            ) : (
              <ol className="flex flex-col gap-1.5">
                {chosen.map((exercise, index) => (
                  <li
                    key={exercise.id}
                    className="flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1.5"
                  >
                    <span className="w-5 shrink-0 text-center text-sm text-muted-foreground">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm">{exercise.name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={index === 0}
                      aria-label={`Move ${exercise.name} up`}
                      onClick={() => move(index, -1)}
                    >
                      <ChevronUp />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={index === chosen.length - 1}
                      aria-label={`Move ${exercise.name} down`}
                      onClick={() => move(index, 1)}
                    >
                      <ChevronDown />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${exercise.name}`}
                      onClick={() =>
                        setValues({
                          ...values,
                          exerciseIds: values.exerciseIds.filter((id) => id !== exercise.id),
                        })
                      }
                    >
                      <X />
                    </Button>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="space-y-2" aria-labelledby="workout-add-label">
            <h3 id="workout-add-label" className="text-sm font-medium">
              Add an exercise
            </h3>
            {exercises.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                You have no active exercises. Create one on the Exercises page first.
              </p>
            ) : available.length === 0 ? (
              <p className="text-sm text-muted-foreground">Every exercise is already in this workout.</p>
            ) : (
              <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto">
                {available.map((exercise) => (
                  <li key={exercise.id}>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full justify-start"
                      aria-label={`Add ${exercise.name}`}
                      onClick={() =>
                        setValues({ ...values, exerciseIds: [...values.exerciseIds, exercise.id] })
                      }
                    >
                      <Plus data-icon="inline-start" />
                      <span className="truncate">{exercise.name}</span>
                      <span className="ml-auto text-xs text-muted-foreground">
                        {unitLabel(exercise.unit)}
                      </span>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="submit" disabled={submitting}>
              {workout ? "Save" : "Add workout"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
