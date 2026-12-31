"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play, Plus } from "lucide-react";

import type { StartableWorkout } from "@/lib/fitness/dashboard/store";
import { startLog } from "@/server-actions/fitness/log-actions";

const rowClass =
  "flex min-h-[4.5rem] w-full items-center gap-3 border-t border-border px-4 py-2.5 text-left outline-none first:border-t-0 hover:bg-accent focus-visible:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset disabled:opacity-60";

/**
 * One tap starts a workout log: from a Workout (its Exercises copied in) or freehand. Dated today
 * in the Account's timezone, like the old Start button; another day is the Log page's job.
 */
export function StartWorkoutList({ workouts }: { workouts: StartableWorkout[] }) {
  const router = useRouter();
  const [startingKey, setStartingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function start(key: string, workoutId?: string) {
    if (startingKey) return;
    setError(null);
    setStartingKey(key);
    try {
      const result = await startLog(workoutId ? { workoutId } : {});
      if (!result.ok) {
        setError(result.error);
        setStartingKey(null);
        return;
      }
      router.push(`/fitness/log/${result.logId}`);
    } catch {
      setError("Couldn't start the workout log. Try again.");
      setStartingKey(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <ul className="overflow-hidden rounded-2xl border border-border bg-card">
        {workouts.map((workout) => (
          <li key={workout.id}>
            <button
              type="button"
              className={rowClass}
              disabled={startingKey !== null}
              aria-label={`Start a workout log from ${workout.name}`}
              onClick={() => void start(workout.id, workout.id)}
            >
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-base font-bold">{workout.name}</span>
                <span className="block truncate text-sm text-muted-foreground">{workout.summary}</span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {startingKey === workout.id ? "Starting…" : (workout.lastDoneLabel ?? "Not done yet")}
              </span>
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Play className="size-[18px]" aria-hidden />
              </span>
            </button>
          </li>
        ))}
        <li>
          <button
            type="button"
            className={rowClass}
            disabled={startingKey !== null}
            aria-label="Start a freehand workout log"
            onClick={() => void start("freehand")}
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-semibold">Freehand</span>
              <span className="block truncate text-sm text-muted-foreground">
                {startingKey === "freehand" ? "Starting…" : "Pick exercises as you go"}
              </span>
            </span>
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-dashed border-input text-muted-foreground">
              <Plus className="size-[18px]" aria-hidden />
            </span>
          </button>
        </li>
      </ul>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
