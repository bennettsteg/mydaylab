import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import {
  monthGrid,
  monthOfDay,
  monthParam,
  monthTitle,
  shiftMonth,
  type YearMonth,
} from "@/lib/fitness/calendar/month";
import type { LogMonthDay } from "@/lib/fitness/calendar/store";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const monthHref = (value: YearMonth) => `/fitness/log?month=${monthParam(value)}`;
const dayHref = (shown: YearMonth, day: string) =>
  `/fitness/log?month=${monthParam(shown)}&day=${day}#day-logs`;

/**
 * Month grid of the Log page. Days with a Workout Log (with Sets) carry a dot; a day links to
 * itself to show what was logged. State lives in the URL (`month`, `day`), so the page stays a
 * server component and a month or day can be linked to. Days are the stored dates of the Logs,
 * and `today` is the Account's today, both resolved on the server.
 */
export function LogCalendar({
  shown,
  days,
  today,
  selected,
}: {
  shown: YearMonth;
  days: LogMonthDay[];
  today: string;
  selected: string | null;
}) {
  const logged = new Map(days.map((entry) => [entry.date, entry.logCount]));
  const title = monthTitle(shown);
  const currentMonth = monthOfDay(today);
  const isCurrentMonth = currentMonth.year === shown.year && currentMonth.month === shown.month;

  return (
    <section className="flex flex-col gap-3" aria-label="Workout log calendar">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <nav className="flex items-center gap-2" aria-label="Change month">
          <Link
            href={monthHref(shiftMonth(shown, -1))}
            aria-label="Previous month"
            className={buttonVariants({ variant: "secondary", size: "icon" })}
          >
            <ChevronLeftIcon />
          </Link>
          {isCurrentMonth ? (
            <span
              aria-disabled
              className={cn(buttonVariants({ variant: "secondary" }), "pointer-events-none opacity-50")}
            >
              Today
            </span>
          ) : (
            <Link href={monthHref(currentMonth)} className={buttonVariants({ variant: "secondary" })}>
              Today
            </Link>
          )}
          <Link
            href={monthHref(shiftMonth(shown, 1))}
            aria-label="Next month"
            className={buttonVariants({ variant: "secondary", size: "icon" })}
          >
            <ChevronRightIcon />
          </Link>
        </nav>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="grid grid-cols-7 border-b border-border bg-muted/40">
          {WEEKDAYS.map((weekday) => (
            <div key={weekday} className="px-1 py-2 text-center text-xs font-medium text-muted-foreground">
              {weekday}
            </div>
          ))}
        </div>
        {monthGrid(shown).map((week, weekIndex) => (
          <div key={weekIndex} className="grid grid-cols-7 border-b border-border last:border-b-0">
            {week.map((cell, dayIndex) => {
              if (!cell) {
                return (
                  <div
                    key={dayIndex}
                    className="min-h-12 border-l border-border bg-surface-sunken first:border-l-0"
                  />
                );
              }
              const count = logged.get(cell.key) ?? 0;
              const isToday = cell.key === today;
              const isSelected = cell.key === selected;
              return (
                <Link
                  key={dayIndex}
                  href={dayHref(shown, cell.key)}
                  scroll={false}
                  aria-current={isSelected ? "date" : undefined}
                  aria-label={`${monthTitle(shown).split(" ")[0]} ${cell.day}${
                    count > 0 ? `, ${count === 1 ? "1 workout log" : `${count} workout logs`}` : ""
                  }`}
                  className={cn(
                    "flex min-h-12 flex-col items-center gap-1 border-l border-border p-1.5 first:border-l-0 hover:bg-accent",
                    isSelected && "bg-accent",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full text-xs font-semibold",
                      isToday && "bg-primary text-primary-foreground",
                    )}
                  >
                    {cell.day}
                  </span>
                  {count > 0 && (
                    <span className="flex gap-0.5" aria-hidden>
                      {Array.from({ length: Math.min(count, 3) }, (_, i) => (
                        <span key={i} className="size-1.5 rounded-full bg-highlight" />
                      ))}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
