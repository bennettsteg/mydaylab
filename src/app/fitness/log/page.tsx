import { LogList } from "@/components/fitness/log/LogList";
import { StartLogPanel } from "@/components/fitness/log/StartLogPanel";
import { openLogPage } from "@/lib/fitness/logs/store";
import { listWorkouts } from "@/lib/fitness/workouts/store";
import { requireUserId } from "@/lib/session";

export default async function FitnessLogPage() {
  const userId = await requireUserId();
  const [{ today, inProgress, recent }, workouts] = await Promise.all([
    openLogPage(userId),
    listWorkouts(userId),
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
