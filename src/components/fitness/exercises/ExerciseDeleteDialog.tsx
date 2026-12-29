"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EXERCISE_HAS_SETS_MESSAGE } from "@/lib/fitness/exercises/validation";
import { archiveExercise, deleteExercise } from "@/server-actions/fitness/exercise-actions";

interface ExerciseDeleteDialogProps {
  /** The Exercise being deleted, or null when the dialog is closed. */
  exercise: { id: string; name: string; hasSets: boolean } | null;
  onClose: () => void;
  /** Called after any change, so the list refreshes. */
  onChanged: () => void;
}

/**
 * Confirm deleting an Exercise. One with logged Sets can't be deleted, so the dialog offers to
 * archive it instead; the server enforces this too, and its refusal is shown the same way.
 */
export function ExerciseDeleteDialog({ exercise, onClose, onChanged }: ExerciseDeleteDialogProps) {
  // The refusal is keyed by Exercise so it is never shown for another one.
  const [failed, setFailed] = useState<{ id: string; error: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const error = failed && failed.id === exercise?.id ? failed.error : null;
  // Archiving is offered for an Exercise with Sets, whether we knew it or the server said so.
  const refused = exercise?.hasSets === true || error === EXERCISE_HAS_SETS_MESSAGE;
  const otherError = error !== null && error !== EXERCISE_HAS_SETS_MESSAGE ? error : null;

  async function run(action: (id: string) => ReturnType<typeof deleteExercise>) {
    if (!exercise) return;
    setSubmitting(true);
    try {
      const result = await action(exercise.id);
      onChanged(); // refreshes the list, whether this worked or the Exercise was already gone
      if (!result.ok) {
        setFailed({ id: exercise.id, error: result.error });
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={exercise !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete {exercise?.name}?</DialogTitle>
          <DialogDescription>
            {refused
              ? EXERCISE_HAS_SETS_MESSAGE
              : "This permanently deletes the exercise. This cannot be undone."}
          </DialogDescription>
        </DialogHeader>
        {otherError && <p className="text-sm text-destructive">{otherError}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          {refused ? (
            <Button type="button" disabled={submitting} onClick={() => run(archiveExercise)}>
              {submitting ? "Archiving…" : "Archive instead"}
            </Button>
          ) : (
            <Button
              type="button"
              variant="destructive"
              disabled={submitting}
              onClick={() => run(deleteExercise)}
            >
              {submitting ? "Deleting…" : "Delete exercise"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
