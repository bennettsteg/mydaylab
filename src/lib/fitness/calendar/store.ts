import { prisma } from "@/lib/db";
import type { LogDetail } from "@/lib/fitness/logs/store";

import {
  groupLogsByDay,
  monthBounds,
  monthParam,
  parseDayParam,
  parseMonthParam,
  type YearMonth,
} from "./month";

/**
 * Read model of the Fitness Log calendar. Every query carries the acting user's id, and a Log
 * counts only if it has a ticked Set (an empty one is not history). A Log belongs to the day
 * stored on it (`FitnessWorkoutLog.localDate`, a plain date); no instant is ever turned into a
 * day here, so changing the Account's timezone later cannot move an old Log.
 */

export interface LogMonthDay {
  /** The stored day, `YYYY-MM-DD`. */
  date: string;
  /** How many Logs with Sets the day has. */
  logCount: number;
}

export interface LogMonth {
  year: number;
  month: number;
  /** Days with at least one Log, oldest first. */
  days: LogMonthDay[];
}

const dateOnly = (value: Date) => value.toISOString().slice(0, 10);

/** Which days of a month have Logs, and how many. A value that isn't a month is an empty one. */
export async function getLogMonth(userId: string, value: YearMonth): Promise<LogMonth> {
  // Round-trips through the link format, which is what rejects anything that isn't a real month.
  const month = value ? parseMonthParam(monthParam(value)) : null;
  if (!month) return { year: value?.year, month: value?.month, days: [] };

  const { from, before } = monthBounds(month);
  const logs = await prisma.fitnessWorkoutLog.findMany({
    where: {
      userId,
      localDate: { gte: new Date(`${from}T00:00:00Z`), lt: new Date(`${before}T00:00:00Z`) },
      sets: { some: {} },
    },
    select: { id: true, localDate: true },
    orderBy: { localDate: "asc" },
  });

  const grouped = groupLogsByDay(logs.map((log) => ({ id: log.id, date: dateOnly(log.localDate) })));
  return {
    ...month,
    days: [...grouped].map(([date, onDay]) => ({ date, logCount: onDay.length })),
  };
}

/**
 * What was logged on one stored day: each Log with its Workout, and the Exercises that have
 * ticked Sets with those Sets, earliest started first. Not a day (or none) answers nothing.
 */
export async function getLogDay(userId: string, date: string): Promise<LogDetail[]> {
  const day = parseDayParam(date);
  if (!day) return [];

  const logs = await prisma.fitnessWorkoutLog.findMany({
    where: { userId, localDate: new Date(`${day}T00:00:00Z`), sets: { some: {} } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      exercises: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], include: { exercise: true } },
      sets: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
    },
  });

  return logs.map((log) => ({
    id: log.id,
    date: dateOnly(log.localDate),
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
