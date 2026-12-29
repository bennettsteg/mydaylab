"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MIN_LOG_YEAR } from "@/lib/fitness/logs/validation";
import { startLog } from "@/server-actions/fitness/log-actions";

export interface StartableWorkout {
  id: string;
  name: string;
  exerciseCount: number;
}

/**
 * Where a Workout Log starts: the day (today in the Account's timezone, or an earlier one to
 * backdate), then either a prominent freehand Start button or one of the Account's Workouts,
 * whose Exercises are copied into the new Log. Either opens the logging screen.
 */
export function StartLogPanel({
  today,
  workouts,
}: {
  today: string;
  workouts: StartableWorkout[];
}) {
  const router = useRouter();
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  async function start(workoutId?: string) {
    setError(null);
    setStarting(true);
    try {
      const result = await startLog({ date, ...(workoutId ? { workoutId } : {}) });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(`/fitness/log/${result.logId}`);
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <div className="flex flex-col gap-1.5 sm:w-48">
          <Label htmlFor="log-date">Date</Label>
          <Input
            id="log-date"
            type="date"
            required
            min={`${MIN_LOG_YEAR}-01-01`}
            max={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <Button type="submit" size="lg" disabled={starting} className="sm:ml-auto">
          <Play data-icon="inline-start" />
          {starting ? "Starting…" : "Start workout"}
        </Button>
      </form>

      {workouts.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold text-muted-foreground">Or start from a workout</p>
          <ul className="flex flex-col gap-2">
            {workouts.map((workout) => (
              <li key={workout.id}>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={starting}
                  className="h-auto w-full justify-between py-2"
                  onClick={() => void start(workout.id)}
                >
                  <span className="truncate">{workout.name}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {workout.exerciseCount} {workout.exerciseCount === 1 ? "exercise" : "exercises"}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
