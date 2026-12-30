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
  exercise: { id: string; name: string; hasSets: boolean } | null;
  onClose: () => void;
  refreshList: () => void;
}

export function ExerciseDeleteDialog({ exercise, onClose, refreshList }: ExerciseDeleteDialogProps) {
  const [failed, setFailed] = useState<{ id: string; error: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const error = failed && failed.id === exercise?.id ? failed.error : null;
  const refused = exercise?.hasSets === true || error === EXERCISE_HAS_SETS_MESSAGE;
  const otherError = error !== null && error !== EXERCISE_HAS_SETS_MESSAGE ? error : null;

  async function run(action: (id: string) => ReturnType<typeof deleteExercise>) {
    if (!exercise) return;
    setSubmitting(true);
    try {
      const result = await action(exercise.id);
      refreshList();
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
