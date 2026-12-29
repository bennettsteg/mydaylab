import type { ActionResult } from "@/lib/actionResult";
import { prisma } from "@/lib/db";
import type { ExerciseUnit } from "@/lib/fitness/exercises/validation";
import { getProfile } from "@/lib/profile/profile";
import { localDate, zonedTimeToInstant } from "@/lib/time";

import { parseLogDate, parseSetInput, type SetInput } from "./validation";

/**
 * Database access for Workout Logs and their Sets. Every query carries the acting user's id (a
 * Log directly; Exercises-in-a-Log and Sets through their Log), so another account's id answers
 * exactly like one that was never there. Callers pass ids that have already been through `isId`.
 *
 * A Workout Log with no ticked Sets is not history. Reads of history (`openLogPage`'s `recent`,
 * and the calendar, Dashboard and Progress reads built on this model) leave it out; the only
 * places that show one are the in-progress list and opening it by id, so a Log started and then
 * interrupted can be resumed.
 */

export const LOG_NOT_FOUND = { ok: false, error: "That workout log no longer exists." } as const;
export const LOG_OR_EXERCISE_NOT_FOUND = {
  ok: false,
  error: "That log or exercise no longer exists.",
} as const;
export const SET_NOT_FOUND = { ok: false, error: "That set no longer exists." } as const;

/** Sets of one Exercise in one Log: more than this is a mistake, not a workout. */
export const MAX_SETS_PER_EXERCISE = 100;
/** How many past Logs the Log page lists. */
export const RECENT_LOG_LIMIT = 30;

export type StartLogResult = { ok: true; logId: string } | { ok: false; error: string };
export type SaveSetResult = { ok: true; setId: string } | { ok: false; error: string };

export interface LoggedSet {
  id: string;
  /** In the Exercise's unit, exactly as entered. */
  weight: number;
  reps: number;
}

export interface LogExerciseDetail {
  exerciseId: string;
  name: string;
  unit: ExerciseUnit;
  archived: boolean;
  /** Ticked Sets only, in row order. */
  sets: LoggedSet[];
}

export interface LogDetail {
  id: string;
  /** The local day the Log belongs to, `YYYY-MM-DD`. */
  date: string;
  /** The Workout it was started from, as it was named then. */
  workoutName: string | null;
  exercises: LogExerciseDetail[];
}

export interface LogSummary {
  id: string;
  date: string;
  workoutName: string | null;
  exerciseNames: string[];
  setCount: number;
}

export interface LogPageData {
  /** Today's local date in the Account's timezone, `YYYY-MM-DD`. */
  today: string;
  timeZone: string;
  /** Logs started and not yet given a ticked Set: resumable, and never history. */
  inProgress: LogSummary[];
  /** Logs with ticked Sets, newest day first. */
  recent: LogSummary[];
}

const dateOnly = (value: Date) => value.toISOString().slice(0, 10);

/** Stored dates are plain days, kept at midnight UTC so they read back as the same day. */
const storedDate = (day: string) => new Date(`${day}T00:00:00Z`);

/**
 * Deletes the Account's Logs that were started before the current local day and still have no
 * Sets. "Started" is when the Log was created, not the day it is dated, so a backdated Log being
 * filled in today is safe. Runs when the Log page opens and when a Log is started; there is no job.
 */
async function deleteStaleEmptyLogs(userId: string, timeZone: string, now: Date): Promise<void> {
  const startOfToday = zonedTimeToInstant(localDate(now, timeZone), "00:00", timeZone);
  await prisma.fitnessWorkoutLog.deleteMany({
    where: { userId, createdAt: { lt: startOfToday }, sets: { none: {} } },
  });
}

/**
 * Starts a freehand Workout Log, dated `input.date` (today in the Account's timezone when left
 * out; backdating is allowed, the future is not). The Log exists from now, empty.
 */
export async function startLog(
  userId: string,
  input: { date?: unknown },
  now: Date = new Date(),
): Promise<StartLogResult> {
  const { timezone } = await getProfile(userId);
  const date = parseLogDate(input?.date, localDate(now, timezone));
  if (!date.ok) return date;

  await deleteStaleEmptyLogs(userId, timezone, now);
  const log = await prisma.fitnessWorkoutLog.create({
    data: { userId, localDate: storedDate(date.value), createdAt: now },
    select: { id: true },
  });
  return { ok: true, logId: log.id };
}

/** One Log with its Exercises and ticked Sets, or null when it isn't this account's. */
export async function getLog(userId: string, logId: string): Promise<LogDetail | null> {
  const log = await prisma.fitnessWorkoutLog.findFirst({
    where: { id: logId, userId },
    include: {
      exercises: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], include: { exercise: true } },
      sets: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
    },
  });
  if (!log) return null;

  return {
    id: log.id,
    date: dateOnly(log.localDate),
    workoutName: log.workoutName,
    exercises: log.exercises.map((entry) => ({
      exerciseId: entry.exerciseId,
      name: entry.exercise.name,
      unit: entry.exercise.unit,
      archived: entry.exercise.archivedAt !== null,
      sets: log.sets
        .filter((set) => set.exerciseId === entry.exerciseId)
        .map((set) => ({ id: set.id, weight: set.weight.toNumber(), reps: set.reps })),
    })),
  };
}

/** Adds an Exercise (one that isn't archived) to the end of a Log. Already there is fine. */
export async function addExerciseToLog(
  userId: string,
  logId: string,
  exerciseId: string,
): Promise<ActionResult> {
  const [log, exercise] = await Promise.all([
    prisma.fitnessWorkoutLog.findFirst({ where: { id: logId, userId }, select: { id: true } }),
    prisma.fitnessExercise.findFirst({
      where: { id: exerciseId, userId, archivedAt: null },
      select: { id: true },
    }),
  ]);
  if (!log || !exercise) return LOG_OR_EXERCISE_NOT_FOUND;

  const position = await prisma.fitnessLogExercise.count({ where: { logId } });
  await prisma.fitnessLogExercise.createMany({
    data: [{ logId, exerciseId, position }],
    skipDuplicates: true,
  });
  return { ok: true };
}

/** Takes an Exercise out of a Log, with any Sets ticked for it. */
export async function removeExerciseFromLog(
  userId: string,
  logId: string,
  exerciseId: string,
): Promise<ActionResult> {
  const log = await prisma.fitnessWorkoutLog.findFirst({
    where: { id: logId, userId },
    select: { id: true },
  });
  if (!log) return LOG_OR_EXERCISE_NOT_FOUND;

  await prisma.$transaction([
    prisma.fitnessSet.deleteMany({ where: { logId, exerciseId } }),
    prisma.fitnessLogExercise.deleteMany({ where: { logId, exerciseId } }),
  ]);
  return { ok: true };
}

/**
 * Ticking a Set row: saves its weight and reps. The Exercise must already be in the Log. The
 * answer carries the new Set's id, which is what unticking deletes.
 */
export async function saveSet(
  userId: string,
  logId: string,
  exerciseId: string,
  input: SetInput,
): Promise<SaveSetResult> {
  const parsed = parseSetInput(input);
  if (!parsed.ok) return parsed;

  const entry = await prisma.fitnessLogExercise.findFirst({
    where: { logId, exerciseId, log: { userId } },
    select: { id: true },
  });
  if (!entry) return LOG_OR_EXERCISE_NOT_FOUND;

  const existing = await prisma.fitnessSet.count({ where: { logId, exerciseId } });
  if (existing >= MAX_SETS_PER_EXERCISE) {
    return {
      ok: false,
      error: `A log can hold at most ${MAX_SETS_PER_EXERCISE} sets of one exercise.`,
    };
  }

  const set = await prisma.fitnessSet.create({
    data: { logId, exerciseId, ...parsed.value },
    select: { id: true },
  });
  return { ok: true, setId: set.id };
}

/** Unticking a Set row: the Set stops existing. */
export async function deleteSet(userId: string, setId: string): Promise<ActionResult> {
  const { count } = await prisma.fitnessSet.deleteMany({ where: { id: setId, log: { userId } } });
  return count > 0 ? { ok: true } : SET_NOT_FOUND;
}

/** Deletes a Log with its Exercises and Sets. The confirmation is the caller's. */
export async function deleteLog(userId: string, logId: string): Promise<ActionResult> {
  const { count } = await prisma.fitnessWorkoutLog.deleteMany({ where: { id: logId, userId } });
  return count > 0 ? { ok: true } : LOG_NOT_FOUND;
}

/**
 * What the Log page shows. Opening it first deletes the Account's stale empty Logs (see
 * `deleteStaleEmptyLogs`), then lists the Logs to resume and the recent history.
 */
export async function openLogPage(userId: string, now: Date = new Date()): Promise<LogPageData> {
  const { timezone } = await getProfile(userId);
  await deleteStaleEmptyLogs(userId, timezone, now);

  const include = {
    exercises: { orderBy: [{ position: "asc" as const }], include: { exercise: true } },
    sets: { select: { exerciseId: true } },
  };
  const [inProgress, recent] = await Promise.all([
    prisma.fitnessWorkoutLog.findMany({
      where: { userId, sets: { none: {} } },
      orderBy: { createdAt: "asc" },
      include,
    }),
    prisma.fitnessWorkoutLog.findMany({
      where: { userId, sets: { some: {} } },
      orderBy: [{ localDate: "desc" }, { createdAt: "desc" }],
      take: RECENT_LOG_LIMIT,
      include,
    }),
  ]);

  const summarise = (log: (typeof recent)[number]): LogSummary => {
    const used = new Set(log.sets.map((set) => set.exerciseId));
    return {
      id: log.id,
      date: dateOnly(log.localDate),
      workoutName: log.workoutName,
      exerciseNames: log.exercises
        .filter((entry) => log.sets.length === 0 || used.has(entry.exerciseId))
        .map((entry) => entry.exercise.name),
      setCount: log.sets.length,
    };
  };

  return {
    today: localDate(now, timezone),
    timeZone: timezone,
    inProgress: inProgress.map(summarise),
    recent: recent.map(summarise),
  };
}
