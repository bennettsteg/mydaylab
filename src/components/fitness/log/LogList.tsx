import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { formatLogDay, setCountLabel } from "@/lib/fitness/logs/format";
import type { LogSummary } from "@/lib/fitness/logs/store";

/** Workout Logs as tappable rows, each opening its logging screen. */
export function LogList({ logs, label }: { logs: LogSummary[]; label: string }) {
  return (
    <ul className="flex flex-col gap-2" aria-label={label}>
      {logs.map((log) => (
        <li key={log.id}>
          <Link
            href={`/fitness/log/${log.id}`}
            className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 hover:bg-accent"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">
                {formatLogDay(log.date)}
                {log.workoutName ? ` · ${log.workoutName}` : ""}
              </p>
              <p className="truncate text-sm text-muted-foreground">
                {log.exerciseNames.length > 0 ? log.exerciseNames.join(", ") : "No exercises yet"}
                {" · "}
                {setCountLabel(log.setCount)}
              </p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
