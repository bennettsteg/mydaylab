"use client";

import { useState } from "react";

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
import {
  DEFAULT_EXERCISE_UNIT,
  EXERCISE_NAME_MAX,
  EXERCISE_NOTE_MAX,
  EXERCISE_UNIT_LOCKED_MESSAGE,
  EXERCISE_UNITS,
  unitLabel,
  type ExerciseUnit,
} from "@/lib/fitness/exercises/validation";
import { createExercise, updateExercise } from "@/server-actions/fitness/exercise-actions";

interface ExerciseFormValues {
  name: string;
  note: string;
  unit: ExerciseUnit;
}

const emptyValues: ExerciseFormValues = { name: "", note: "", unit: DEFAULT_EXERCISE_UNIT };

function toValues(exercise: ExerciseRow | null): ExerciseFormValues {
  if (!exercise) return emptyValues;
  return { name: exercise.name, note: exercise.note ?? "", unit: exercise.unit };
}

interface ExerciseFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The Exercise being edited, or null to add a new one. */
  exercise: ExerciseRow | null;
  onSaved: () => void;
}

/** The one add/edit form for Exercises. The unit is locked once the Exercise has logged Sets. */
export function ExerciseFormDialog({
  open,
  onOpenChange,
  exercise,
  onSaved,
}: ExerciseFormDialogProps) {
  const [values, setValues] = useState<ExerciseFormValues>(emptyValues);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);

  // Reset local state each time the dialog goes from closed to open, picking up whichever
  // Exercise (or none) it was opened for.
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setValues(toValues(exercise));
      setError(null);
    }
  }

  const unitLocked = exercise?.hasSets === true;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.name.trim()) {
      setError("Enter an exercise name.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const input = {
        name: values.name.trim(),
        note: values.note.trim() || null,
        unit: values.unit,
      };
      const result = exercise
        ? await updateExercise(exercise.id, input)
        : await createExercise(input);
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
          <DialogTitle>{exercise ? "Edit exercise" : "Add exercise"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="exercise-name">Name</Label>
            <Input
              id="exercise-name"
              required
              maxLength={EXERCISE_NAME_MAX}
              value={values.name}
              placeholder="e.g. Chest Press"
              onChange={(e) => setValues({ ...values, name: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="exercise-note">Muscle group or note (optional)</Label>
            <Input
              id="exercise-note"
              maxLength={EXERCISE_NOTE_MAX}
              value={values.note}
              placeholder="e.g. Chest"
              onChange={(e) => setValues({ ...values, note: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <span id="exercise-unit-label" className="text-sm font-medium">
              Unit
            </span>
            <div role="radiogroup" aria-labelledby="exercise-unit-label" className="flex gap-2">
              {EXERCISE_UNITS.map((unit) => (
                <Button
                  key={unit}
                  type="button"
                  role="radio"
                  aria-checked={values.unit === unit}
                  variant={values.unit === unit ? "default" : "outline"}
                  disabled={unitLocked}
                  onClick={() => setValues({ ...values, unit })}
                >
                  {unitLabel(unit)}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {unitLocked
                ? EXERCISE_UNIT_LOCKED_MESSAGE
                : "Weights are saved in this unit, so pick the one your machine uses. It locks once you log a set."}
            </p>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="submit" disabled={submitting}>
              {exercise ? "Save" : "Add exercise"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
