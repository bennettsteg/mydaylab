import { DayLogs } from "@/components/fitness/log/DayLogs";
import { LogCalendar } from "@/components/fitness/log/LogCalendar";
import { LogList } from "@/components/fitness/log/LogList";
import { StartLogPanel } from "@/components/fitness/log/StartLogPanel";
import { monthOfDay, parseDayParam, parseMonthParam } from "@/lib/fitness/calendar/month";
import { getLogDay, getLogMonth } from "@/lib/fitness/calendar/store";
import { openLogPage } from "@/lib/fitness/logs/store";
import { listWorkouts } from "@/lib/fitness/workouts/store";
import { requireUserId } from "@/lib/session";

export default async function FitnessLogPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const userId = await requireUserId();
  const params = await searchParams;
  const [{ today, inProgress, recent }, workouts] = await Promise.all([
    openLogPage(userId),
    listWorkouts(userId),
  ]);

  // `month` and `day` come from the link; anything that isn't one falls back to the day's month.
  const day = parseDayParam(params.day);
  const shown = parseMonthParam(params.month) ?? monthOfDay(day ?? today);
  const [month, dayLogs] = await Promise.all([
    getLogMonth(userId, shown),
    day ? getLogDay(userId, day) : Promise.resolve(null),
  ]);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold">Log</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Record a workout, or look back at past ones
        </p>
      </div>

      <StartLogPanel
        today={today}
        workouts={workouts.map((w) => ({ id: w.id, name: w.name, exerciseCount: w.exercises.length }))}
      />

      <LogCalendar shown={shown} days={month.days} today={today} selected={day} />
      {day && dayLogs ? (
        <DayLogs day={day} logs={dayLogs} />
      ) : (
        <p className="text-sm text-muted-foreground">Tap a day to see what you logged.</p>
      )}

      {inProgress.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-muted-foreground">In progress</h2>
          <LogList logs={inProgress} label="In progress" />
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-muted-foreground">Recent</h2>
        {recent.length > 0 ? (
          <LogList logs={recent} label="Recent workouts" />
        ) : (
          <p className="rounded-xl border border-dashed border-border bg-card px-6 py-8 text-center text-sm text-muted-foreground">
            No workouts logged yet. Create an exercise first, then start a workout above.
          </p>
        )}
      </section>
    </div>
  );
}
