import Link from "next/link";
import { Check, ChevronRight, Dumbbell } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { weekdayName, type WeekDot } from "@/lib/fitness/dashboard/dates";
import type { FitnessDashboard } from "@/lib/fitness/dashboard/store";
import { formatLogDay, setCountLabel } from "@/lib/fitness/logs/format";

import { StartWorkoutList } from "./StartWorkoutList";

const logsLabel = (count: number) => (count === 1 ? "workout log" : "workout logs");

function dayStatus(day: WeekDot) {
  if (day.logCount === 0) return `${day.weekday}: no workout log${day.isToday ? " yet" : ""}`;
  return `${day.weekday}: ${day.logCount} ${logsLabel(day.logCount)}`;
}

function WeekDots({ days }: { days: WeekDot[] }) {
  return (
    <ol className="flex gap-2">
      {days.map((day) => {
        const logged = day.logCount > 0;
        return (
          <li
            key={day.date}
            aria-label={dayStatus(day)}
            aria-current={day.isToday ? "date" : undefined}
            className={`flex h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold ${
              day.isToday && logged
                ? "ring-2 ring-primary ring-offset-2 ring-offset-background "
                : ""
            }${
              logged
                ? "bg-primary text-primary-foreground"
                : day.isToday
                  ? "border-2 border-primary text-foreground"
                  : "bg-secondary text-muted-foreground"
            }`}
          >
            <span aria-hidden>{day.letter}</span>
            {logged && <Check className="size-3.5" aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}

export function DashboardView({ dashboard }: { dashboard: FitnessDashboard }) {
  const { today, lastWorkout, weekCount, weekDays, workouts, hasActiveExercises, hasWorkouts } =
    dashboard;
  const todayCount = weekDays.find((day) => day.isToday)?.logCount ?? 0;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-2xl flex-1 flex-col gap-6 md:mx-0">
      <div>
        <h1 className="text-[2rem] leading-[1.1] font-bold tracking-tight">{weekdayName(today)}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {todayCount === 0
            ? "Nothing logged today"
            : `${todayCount} ${logsLabel(todayCount)} today`}
        </p>
      </div>

      {hasActiveExercises ? (
        <section aria-labelledby="start-heading" className="flex flex-col gap-2">
          <h2 id="start-heading" className="text-sm font-semibold text-muted-foreground">
            Start a workout
          </h2>
          <StartWorkoutList workouts={workouts} />
          {!hasWorkouts && (
            <p className="text-sm text-muted-foreground">
              Do the same exercises often?{" "}
              <Link
                href="/fitness/workouts"
                className="text-highlight underline-offset-4 hover:underline"
              >
                Create a workout
              </Link>{" "}
              to start from it in one tap.
            </p>
          )}
          <Link
            href="/fitness/log"
            className="inline-flex min-h-11 w-fit items-center text-sm text-highlight underline-offset-4 hover:underline"
          >
            Start for another day
          </Link>
        </section>
      ) : (
        <section className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Dumbbell className="size-6" aria-hidden />
          </span>
          <h2 className="text-lg font-semibold">Create your first exercise</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            Exercises are what you track, like Chest Press. Add one, then start your first workout
            log.
          </p>
          <Link
            href="/fitness/exercises"
            className={buttonVariants({ size: "lg", className: "h-11 px-5" })}
          >
            Create an exercise
          </Link>
        </section>
      )}

      <section aria-labelledby="this-week-heading" className="flex flex-col gap-2">
        <h2 id="this-week-heading" className="text-sm font-semibold text-muted-foreground">
          This week
        </h2>
        <WeekDots days={weekDays} />
        <p className="text-sm text-muted-foreground">
          {weekCount} {logsLabel(weekCount)} this week
        </p>
      </section>

      {(lastWorkout || hasActiveExercises) && (
        <section aria-labelledby="last-workout-heading" className="flex flex-col gap-2">
          <h2 id="last-workout-heading" className="text-sm font-semibold text-muted-foreground">
            Last workout log
          </h2>
          {lastWorkout ? (
            <Link
              href={`/fitness/log/${lastWorkout.id}`}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 hover:bg-accent"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">
                  {lastWorkout.workoutName ? `${lastWorkout.workoutName} · ` : ""}
                  {lastWorkout.daysAgoLabel}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {formatLogDay(lastWorkout.date)}
                  {" · "}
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
              {hasWorkouts
                ? "Tap a workout above to log your first."
                : "Tap Freehand above to log your first."}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
