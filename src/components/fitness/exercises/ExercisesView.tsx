"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Pencil, Plus, Search, Trash2, Weight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { filterExercises } from "@/lib/fitness/exercises/search";
import type { ExerciseLists, ExerciseRow } from "@/lib/fitness/exercises/store";
import { unitLabel } from "@/lib/fitness/exercises/validation";
import { archiveExercise, unarchiveExercise } from "@/server-actions/fitness/exercise-actions";

import { ExerciseDeleteDialog } from "./ExerciseDeleteDialog";
import { ExerciseFormDialog } from "./ExerciseFormDialog";

function ExerciseItem({
  exercise,
  archived,
  busy,
  onEdit,
  onToggleArchive,
  onDelete,
}: {
  exercise: ExerciseRow;
  archived: boolean;
  busy: boolean;
  onEdit: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{exercise.name}</p>
        <p className="truncate text-sm text-muted-foreground">
          {exercise.note ? `${exercise.note} · ` : ""}
          {unitLabel(exercise.unit)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Edit ${exercise.name}`}
          onClick={onEdit}
        >
          <Pencil />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={busy}
          aria-label={`${archived ? "Unarchive" : "Archive"} ${exercise.name}`}
          onClick={onToggleArchive}
        >
          {archived ? <ArchiveRestore /> : <Archive />}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Delete ${exercise.name}`}
          onClick={onDelete}
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}

export function ExercisesView({ exercises }: { exercises: ExerciseLists }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExerciseRow | null>(null);
  const [deleting, setDeleting] = useState<ExerciseRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshList = () => router.refresh();

  const active = filterExercises(exercises.active, query);
  const archived = filterExercises(exercises.archived, query);
  const total = exercises.active.length + exercises.archived.length;

  function openAdd() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(exercise: ExerciseRow) {
    setEditing(exercise);
    setFormOpen(true);
  }

  async function toggleArchive(exercise: ExerciseRow, archive: boolean) {
    setBusyId(exercise.id);
    setError(null);
    try {
      const result = archive
        ? await archiveExercise(exercise.id)
        : await unarchiveExercise(exercise.id);
      if (!result.ok) setError(result.error);
      refreshList();
    } finally {
      setBusyId(null);
    }
  }

  function renderList(rows: ExerciseRow[], isArchived: boolean) {
    return (
      <ul className="flex flex-col gap-2">
        {rows.map((exercise) => (
          <ExerciseItem
            key={exercise.id}
            exercise={exercise}
            archived={isArchived}
            busy={busyId === exercise.id}
            onEdit={() => openEdit(exercise)}
            onToggleArchive={() => toggleArchive(exercise, !isArchived)}
            onDelete={() => setDeleting(exercise)}
          />
        ))}
      </ul>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Exercises</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {total} {total === 1 ? "exercise" : "exercises"}
          </p>
        </div>
        <Button type="button" onClick={openAdd}>
          <Plus data-icon="inline-start" />
          Add exercise
        </Button>
      </div>

      {total === 0 ? (
        <section className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Weight className="size-6" />
          </span>
          <p className="max-w-sm text-sm text-muted-foreground">
            No exercises yet. Add your first one, with its unit in kg or lb, to get started.
          </p>
        </section>
      ) : (
        <>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              aria-label="Search exercises"
              placeholder="Search exercises"
              className="pl-8"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          {active.length === 0 && archived.length === 0 && (
            <p className="text-sm text-muted-foreground">No exercises match your search.</p>
          )}

          {active.length > 0 && renderList(active, false)}
          {exercises.active.length === 0 && query.trim() === "" && (
            <p className="text-sm text-muted-foreground">
              Every exercise is archived. Unarchive one to use it again.
            </p>
          )}

          {archived.length > 0 && (
            <section className="flex flex-col gap-2" aria-label="Archived exercises">
              <h2 className="mt-2 text-sm font-semibold text-muted-foreground">
                Archived ({archived.length})
              </h2>
              {renderList(archived, true)}
            </section>
          )}
        </>
      )}

      <ExerciseFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        exercise={editing}
        onSaved={refreshList}
      />
      <ExerciseDeleteDialog
        exercise={deleting}
        onClose={() => setDeleting(null)}
        refreshList={refreshList}
      />
    </div>
  );
}
