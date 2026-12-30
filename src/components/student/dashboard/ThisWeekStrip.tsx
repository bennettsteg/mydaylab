import type { WeekDay } from "@/lib/student/dashboard/summary";

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function ThisWeekStrip({ days }: { days: WeekDay[] }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 md:p-6" aria-labelledby="week-heading">
      <h2 id="week-heading" className="text-xl font-bold">
        This week
      </h2>
      <ol className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2">
        {days.map((d) => (
          <li
            key={d.date}
            aria-current={d.isToday ? "date" : undefined}
            aria-label={`${DAY_LABELS[d.mondayBasedWeekday]} ${d.dayOfMonth}: ${d.dueCount} due`}
            className={`flex flex-col items-center gap-1 rounded-lg px-0.5 py-2.5 ${
              d.isToday ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"
            }`}
          >
            <span className="text-[11px] font-semibold">{DAY_LABELS[d.mondayBasedWeekday]}</span>
            <span className="text-lg leading-none font-bold">{d.dayOfMonth}</span>
            <span
              className={`text-xs ${d.isToday ? "text-primary-foreground" : "text-muted-foreground"}`}
            >
              {d.dueCount}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-muted-foreground">
        Number under each date is assignments due.
      </p>
    </section>
  );
}
