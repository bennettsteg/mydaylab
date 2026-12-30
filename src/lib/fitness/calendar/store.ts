import { prisma } from "@/lib/db";
import type { LogDetail } from "@/lib/fitness/logs/store";
import { dayOfUtcMidnight, utcMidnightOf } from "@/lib/fitness/plainDay";
import { HAS_TICKED_SETS } from "@/lib/fitness/shared";

import {
  groupLogsByDay,
  monthBounds,
  monthParam,
  parseDayParam,
  parseMonthParam,
  type YearMonth,
} from "./month";

export interface LogMonthDay {
  date: string;
  logCount: number;
}

export interface LogMonth {
  year: number;
  month: number;
  days: LogMonthDay[];
}

export async function getLogMonth(userId: string, value: YearMonth): Promise<LogMonth> {
  const month = value ? parseMonthParam(monthParam(value)) : null;
  if (!month) return { year: value?.year, month: value?.month, days: [] };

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

export async function getLogDay(userId: string, date: string): Promise<LogDetail[]> {
  const day = parseDayParam(date);
  if (!day) return [];

  const logs = await prisma.fitnessWorkoutLog.findMany({
    where: { userId, localDate: utcMidnightOf(day), ...HAS_TICKED_SETS },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      exercises: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], include: { exercise: true } },
      sets: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
    },
  });

  return logs.map((log) => ({
    id: log.id,
    date: dayOfUtcMidnight(log.localDate),
    workoutName: log.workoutName,
    exercises: log.exercises
      .map((entry) => ({
        exerciseId: entry.exerciseId,
        name: entry.exercise.name,
        unit: entry.exercise.unit,
        archived: entry.exercise.archivedAt !== null,
        sets: log.sets
          .filter((set) => set.exerciseId === entry.exerciseId)
          .map((set) => ({ id: set.id, weight: set.weight.toNumber(), reps: set.reps })),
      }))
      .filter((entry) => entry.sets.length > 0),
  }));
}
