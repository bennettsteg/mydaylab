"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play, Plus } from "lucide-react";

import type { StartableWorkout } from "@/lib/fitness/dashboard/store";
import { startLog } from "@/server-actions/fitness/log-actions";

/** The row being started: a Workout's, or freehand when it names none. */
interface Start {
  workoutId?: string;
}

interface StartRowProps {
  kind: "workout" | "freehand";
  title: string;
  subtitle: string;
  /** Small text on the right, before the icon. */
  meta?: string;
  ariaLabel: string;
  disabled: boolean;
  onStart: () => void;
}

function StartRow({ kind, title, subtitle, meta, ariaLabel, disabled, onStart }: StartRowProps) {
  const workout = kind === "workout";
  return (
    <li>
      <button
        type="button"
        className="flex min-h-[4.5rem] w-full items-center gap-3 px-4 py-2.5 text-left outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset disabled:opacity-60"
        disabled={disabled}
        aria-label={ariaLabel}
        onClick={onStart}
      >
        <span className="min-w-0 flex-1">
          <span
            className={
              workout ? "line-clamp-2 text-base font-bold" : "block truncate text-base font-semibold"
            }
          >
            {title}
          </span>
          <span className="block truncate text-sm text-muted-foreground">{subtitle}</span>
        </span>
        {meta && <span className="shrink-0 text-xs text-muted-foreground">{meta}</span>}
        {workout ? (
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Play className="size-[18px]" aria-hidden />
          </span>
        ) : (
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-dashed border-input text-muted-foreground">
            <Plus className="size-[18px]" aria-hidden />
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * One tap starts a workout log: from a Workout (its Exercises copied in) or freehand. Dated today
 * in the Account's timezone; another day is the Log page's job.
 */
export function StartWorkoutList({ workouts }: { workouts: StartableWorkout[] }) {
  const router = useRouter();
  const [starting, setStarting] = useState<Start | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function start(what: Start) {
    if (starting) return;
    setError(null);
    setStarting(what);
    try {
      const result = await startLog(what);
      if (!result.ok) {
        setError(result.error);
        setStarting(null);
        return;
      }
      // Stays "starting" through the navigation, so a second tap can't start a second log.
      router.push(`/fitness/log/${result.logId}`);
    } catch {
      setError("Couldn't start the workout log. Try again.");
      setStarting(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {workouts.map((workout) => (
          <StartRow
            key={workout.id}
            kind="workout"
            title={workout.name}
            subtitle={workout.summary}
            meta={
              starting?.workoutId === workout.id
                ? "Starting…"
                : (workout.lastDoneLabel ?? "Not done yet")
            }
            ariaLabel={`Start a workout log from ${workout.name}`}
            disabled={starting !== null}
            onStart={() => void start({ workoutId: workout.id })}
          />
        ))}
        <StartRow
          kind="freehand"
          title="Freehand"
          subtitle={
            starting !== null && starting.workoutId === undefined
              ? "Starting…"
              : "Pick exercises as you go"
          }
          ariaLabel="Start a freehand workout log"
          disabled={starting !== null}
          onStart={() => void start({})}
        />
      </ul>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
