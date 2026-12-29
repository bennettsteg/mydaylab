"use client";

import { useRouter } from "next/navigation";
import { TrendingUp } from "lucide-react";

import { Label } from "@/components/ui/label";
import type { ExerciseLists } from "@/lib/fitness/exercises/store";
import { formatChange, formatWeight } from "@/lib/fitness/progress/format";
import type { ExerciseProgression } from "@/lib/fitness/progress/store";

import { ProgressChart } from "./ProgressChart";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-xl font-bold">{value}</dd>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Progress: an Exercise picker (archived ones too), its summary and the strength chart. */
export function ProgressView({
  exercises,
  progression,
}: {
  exercises: ExerciseLists;
  /** The chosen Exercise's Progression; null when the account has no Exercises at all. */
  progression: ExerciseProgression | null;
}) {
  const router = useRouter();
  const selected = progression?.exercise;
  const hasExercises = exercises.active.length + exercises.archived.length > 0;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold">Progress</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          How the weight on each Exercise has changed
        </p>
      </div>

      {!hasExercises || !progression || !selected ? (
        <section className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <TrendingUp className="size-6" />
          </span>
          <p className="max-w-sm text-sm text-muted-foreground">
            Nothing to chart yet. Create an Exercise and start a workout log, and its strength progress
            shows up here.
          </p>
        </section>
      ) : (
        <>
          <div className="space-y-2">
            <Label htmlFor="progress-exercise" className="font-semibold">
              Exercise
            </Label>
            <select
              id="progress-exercise"
              value={selected.id}
              onChange={(e) =>
                router.replace(`/fitness/progress?exercise=${encodeURIComponent(e.target.value)}`)
              }
              className="h-11 w-full rounded-lg border border-input bg-card px-2.5 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:max-w-sm"
            >
              {exercises.active.length > 0 && (
                <optgroup label="Exercises">
                  {exercises.active.map((exercise) => (
                    <option key={exercise.id} value={exercise.id}>
                      {exercise.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {exercises.archived.length > 0 && (
                <optgroup label="Archived">
                  {exercises.archived.map((exercise) => (
                    <option key={exercise.id} value={exercise.id}>
                      {exercise.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          {progression.summary === null ? (
            <section className="rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
              {selected.name} has no logged sets yet. Tick a set in a workout log and its progress
              shows up here.
            </section>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="Starting weight" value={formatWeight(progression.summary.start, selected.unit)} />
                <Stat label="Current weight" value={formatWeight(progression.summary.current, selected.unit)} />
                <Stat
                  label="Change"
                  value={formatChange(progression.summary.change, selected.unit)}
                  hint="Current minus starting"
                />
                <Stat label="Personal best" value={formatWeight(progression.summary.best, selected.unit)} />
              </dl>

              <section
                aria-label={`${selected.name} progress chart`}
                className="max-w-3xl rounded-xl border border-border bg-card p-3 sm:p-4"
              >
                <p className="mb-2 text-sm text-muted-foreground">
                  Heaviest set in each workout log. Tap or hover a point for the details.
                </p>
                <ProgressChart
                  key={selected.id}
                  points={progression.points}
                  unit={selected.unit}
                  exerciseName={selected.name}
                />
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
