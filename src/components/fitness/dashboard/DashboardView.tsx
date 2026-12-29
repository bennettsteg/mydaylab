import Link from "next/link";
import { CalendarCheck, ChevronRight, Dumbbell } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import type { FitnessDashboard } from "@/lib/fitness/dashboard/store";
import { formatLogDay, setCountLabel } from "@/lib/fitness/logs/format";

import { StartWorkoutButton } from "./StartWorkoutButton";

const weekLabel = (count: number) => (count === 1 ? "workout log" : "workout logs");

/**
 * The Fitness Dashboard: a prominent Start workout action (or, with no Exercise to log yet, the
 * step that comes first), when the Account last trained and what it was, and the week's count.
 */
export function DashboardView({ dashboard }: { dashboard: FitnessDashboard }) {
  const { lastWorkout, weekCount, hasExercises, hasWorkouts } = dashboard;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your last workout log and this week at a glance
        </p>
      </div>

      {hasExercises ? (
        <div className="flex flex-col gap-2">
          <StartWorkoutButton />
          <p className="text-sm text-muted-foreground">
            Or{" "}
            <Link href="/fitness/log" className="text-highlight underline-offset-4 hover:underline">
              start from a workout or another day
            </Link>
            .
          </p>
        </div>
      ) : (
        <section className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Dumbbell className="size-6" aria-hidden />
          </span>
          <h2 className="text-lg font-semibold">Create your first exercise</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            Exercises are what you track, like Chest Press. Add one, then start your first workout log.
          </p>
          <Link href="/fitness/exercises" className={buttonVariants({ size: "lg" })}>
            Create an exercise
          </Link>
        </section>
      )}

      {hasExercises && !hasWorkouts && (
        <p className="rounded-xl border border-dashed border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Do the same exercises often?{" "}
          <Link href="/fitness/workouts" className="text-highlight underline-offset-4 hover:underline">
            Create a workout
          </Link>{" "}
          to start a workout log from it in one tap.
        </p>
      )}

      <section aria-labelledby="last-workout-heading" className="flex flex-col gap-2">
        <h2 id="last-workout-heading" className="text-sm font-semibold text-muted-foreground">
          Last workout log
        </h2>
        {lastWorkout ? (
          <Link
            href={`/fitness/log/${lastWorkout.id}`}
            className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-4 hover:bg-accent"
          >
            <div className="min-w-0 flex-1">
              <p className="text-2xl font-bold">{lastWorkout.daysAgoLabel}</p>
              <p className="truncate font-medium">
                {formatLogDay(lastWorkout.date)}
                {lastWorkout.workoutName ? ` · ${lastWorkout.workoutName}` : ""}
              </p>
              <p className="truncate text-sm text-muted-foreground">
                {lastWorkout.exerciseNames.join(", ")}
                {" · "}
                {setCountLabel(lastWorkout.setCount)}
              </p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        ) : (
          <p className="rounded-xl border border-dashed border-border bg-card px-6 py-8 text-center text-sm text-muted-foreground">
            No workout logs yet.{" "}
            {hasExercises
              ? "Tap Start workout to log your first."
              : "Create an exercise, then start your first workout log."}
          </p>
        )}
      </section>

      <section aria-labelledby="this-week-heading" className="flex flex-col gap-2">
        <h2 id="this-week-heading" className="text-sm font-semibold text-muted-foreground">
          This week
        </h2>
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-4">
          <CalendarCheck className="size-6 shrink-0 text-primary" aria-hidden />
          <p>
            <span className="text-2xl font-bold">{weekCount}</span>{" "}
            <span className="text-muted-foreground">{weekLabel(weekCount)} this week</span>
          </p>
        </div>
      </section>
    </div>
  );
}
