import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { dayLogLabel, formatSetLine } from "@/lib/fitness/calendar/format";
import { formatLogDay } from "@/lib/fitness/logs/format";
import type { LogDetail } from "@/lib/fitness/logs/store";

/**
 * What was logged on the day picked in the calendar: each Log with its Workout, Exercises and
 * Sets (weight and reps in the Exercise's own unit). Two Logs on one day are two cards.
 */
export function DayLogs({ day, logs }: { day: string; logs: LogDetail[] }) {
  return (
    <section id="day-logs" className="flex scroll-mt-4 flex-col gap-2" aria-label={formatLogDay(day)}>
      <h2 className="text-sm font-semibold text-muted-foreground">{formatLogDay(day)}</h2>
      {logs.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card px-6 py-6 text-center text-sm text-muted-foreground">
          No workout log for this day.
        </p>
      ) : (
        logs.map((log) => (
          <article key={log.id} className="rounded-xl border border-border bg-card p-4">
            <Link
              href={`/fitness/log/${log.id}`}
              className="flex items-center justify-between gap-3 hover:text-highlight"
            >
              <h3 className="min-w-0 truncate font-semibold">{dayLogLabel(log.workoutName)}</h3>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
            <ul className="mt-3 flex flex-col gap-3">
              {log.exercises.map((exercise) => (
                <li key={exercise.exerciseId}>
                  <p className="text-sm font-medium">{exercise.name}</p>
                  <ol className="mt-1 flex flex-col gap-0.5 text-sm text-muted-foreground">
                    {exercise.sets.map((set, index) => (
                      <li key={set.id} className="flex gap-3">
                        <span className="w-5 text-right tabular-nums">{index + 1}</span>
                        <span className="tabular-nums">
                          {formatSetLine(set.weight, set.reps, exercise.unit)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ul>
          </article>
        ))
      )}
    </section>
  );
}
