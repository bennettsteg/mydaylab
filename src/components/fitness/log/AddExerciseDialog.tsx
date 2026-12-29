"use client";

import { useState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { filterExercises } from "@/lib/fitness/exercises/search";
import type { ExerciseRow } from "@/lib/fitness/exercises/store";
import { unitLabel } from "@/lib/fitness/exercises/validation";

interface AddExerciseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The Account's active Exercises that are not already in the Log. */
  choices: ExerciseRow[];
  /** Whether the Account has no active Exercises at all, as opposed to all being in the Log. */
  noExercisesYet: boolean;
  onPick: (exercise: ExerciseRow) => void;
  error: string | null;
  busy: boolean;
}

/** The picker behind "Add exercise": a searchable list of the Account's Exercises. */
export function AddExerciseDialog({
  open,
  onOpenChange,
  choices,
  noExercisesYet,
  onPick,
  error,
  busy,
}: AddExerciseDialogProps) {
  const [query, setQuery] = useState("");
  const shown = filterExercises(choices, query);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add exercise</DialogTitle>
          <DialogDescription>Pick an exercise to add to this workout log.</DialogDescription>
        </DialogHeader>

        {noExercisesYet ? (
          <p className="text-sm text-muted-foreground">
            You have no exercises yet.{" "}
            <Link href="/fitness/exercises" className="text-highlight underline">
              Create one on the Exercises page
            </Link>
            , then come back.
          </p>
        ) : choices.length === 0 ? (
          <p className="text-sm text-muted-foreground">Every exercise is already in this workout log.</p>
        ) : (
          <>
            <Input
              type="search"
              aria-label="Search exercises"
              placeholder="Search exercises"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {shown.length === 0 && (
              <p className="text-sm text-muted-foreground">No exercises match your search.</p>
            )}
            <ul className="flex flex-col gap-2">
              {shown.map((exercise) => (
                <li key={exercise.id}>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-auto w-full justify-between px-3 py-2"
                    disabled={busy}
                    onClick={() => onPick(exercise)}
                  >
                    <span className="truncate">{exercise.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {exercise.note ? `${exercise.note} · ` : ""}
                      {unitLabel(exercise.unit)}
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}
