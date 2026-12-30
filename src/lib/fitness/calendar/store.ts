import { prisma } from "@/lib/db";
import { toLogDetail } from "@/lib/fitness/logs/detail";
import type { LogDetail } from "@/lib/fitness/logs/store";
import { dayOfUtcMidnight, type LocalDate, monthBounds, type YearMonth, utcMidnightOf } from "@/lib/time";
import { HAS_TICKED_SETS } from "@/lib/fitness/shared";

import { groupLogsByDay, parseYearMonth } from "./month";

export interface LogMonthDay {
  date: LocalDate;
  logCount: number;
}

export interface LogMonth extends Partial<YearMonth> {
  days: LogMonthDay[];
}

export async function getLogMonth(userId: string, value: unknown): Promise<LogMonth> {
  const month = parseYearMonth(value);
  if (!month) return { days: [] };

  const { from, before } = monthBounds(month);
  const logs = await prisma.fitnessWorkoutLog.findMany({
    where: {
      userId,
      localDate: { gte: utcMidnightOf(from), lt: utcMidnightOf(before) },
      ...HAS_TICKED_SETS,
    },
    select: { id: true, localDate: true },
    orderBy: { localDate: "asc" },
  });

  const grouped = groupLogsByDay(
    logs.map((log) => ({ id: log.id, date: dayOfUtcMidnight(log.localDate) })),
  );
  return {
    ...month,
    days: [...grouped].map(([date, onDay]) => ({ date, logCount: onDay.length })),
  };
}

export async function getLogDay(userId: string, day: LocalDate): Promise<LogDetail[]> {
  const logs = await prisma.fitnessWorkoutLog.findMany({
    where: { userId, localDate: utcMidnightOf(day), ...HAS_TICKED_SETS },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      exercises: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], include: { exercise: true } },
      sets: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
    },
  });

  return logs.map((log) => {
    const detail = toLogDetail(log);
    return { ...detail, exercises: detail.exercises.filter((entry) => entry.sets.length > 0) };
  });
}
