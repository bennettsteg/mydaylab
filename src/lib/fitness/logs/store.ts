import type { ActionResult } from "@/lib/actionResult";
import { prisma } from "@/lib/db";
import type { ExerciseUnit } from "@/lib/fitness/exercises/validation";
import { dayOfUtcMidnight, utcMidnightOf } from "@/lib/fitness/plainDay";
import { HAS_TICKED_SETS, NO_TICKED_SETS, WORKOUT_NOT_FOUND } from "@/lib/fitness/shared";
import { isId } from "@/lib/ids";
import { getProfile } from "@/lib/profile/profile";
import { localDate, zonedTimeToInstant } from "@/lib/time";

import { latestLogPerExercise, type PreviousSet } from "./prefill";
import {
  MAX_SETS_PER_EXERCISE,
  parseLogDate,
  parseSetInput,
  type SetInput,
} from "./validation";

export const LOG_NOT_FOUND = { ok: false, error: "That workout log no longer exists." } as const;
export const LOG_OR_EXERCISE_NOT_FOUND = {
  ok: false,
  error: "That log or exercise no longer exists.",
} as const;
export const SET_NOT_FOUND = { ok: false, error: "That set no longer exists." } as const;

export const RECENT_LOG_LIMIT = 30;

export type StartLogResult = { ok: true; logId: string } | { ok: false; error: string };
export type AddExerciseResult =
  | { ok: true; previous: PreviousSet[] }
  | { ok: false; error: string };
export type SaveSetResult = { ok: true; setId: string } | { ok: false; error: string };

export interface LoggedSet {
  id: string;
  weight: number;
  reps: number;
}

export interface LogExerciseDetail {
  exerciseId: string;
  name: string;
  unit: ExerciseUnit;
  archived: boolean;
  sets: LoggedSet[];
}

export interface LogDetail {
  id: string;
  date: string;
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
  today: string;
  timeZone: string;
  inProgress: LogSummary[];
  recent: LogSummary[];
}

async function deleteStaleEmptyLogs(userId: string, timeZone: string, now: Date): Promise<void> {
  const startOfToday = zonedTimeToInstant(localDate(now, timeZone), "00:00", timeZone);
  await prisma.fitnessWorkoutLog.deleteMany({
    where: { userId, createdAt: { lt: startOfToday }, ...NO_TICKED_SETS },
  });
}

export async function startLog(
  userId: string,
  input: { date?: unknown; workoutId?: unknown },
  now: Date = new Date(),
): Promise<StartLogResult> {
  const { timezone } = await getProfile(userId);
  const date = parseLogDate(input?.date, localDate(now, timezone));
  if (!date.ok) return date;

  const workoutId = input?.workoutId;
  let from: { id: string; name: string; exerciseIds: string[] } | null = null;
  if (workoutId !== undefined && workoutId !== null) {
    const workout = isId(workoutId)
      ? await prisma.fitnessWorkout.findFirst({
          where: { id: workoutId, userId },
          include: {
            exercises: {
              orderBy: [{ position: "asc" }, { id: "asc" }],
              where: { exercise: { userId, archivedAt: null } },
            },
          },
        })
      : null;
    if (!workout) return WORKOUT_NOT_FOUND;
    from = {
      id: workout.id,
      name: workout.name,
      exerciseIds: workout.exercises.map((entry) => entry.exerciseId),
    };
  }

  await deleteStaleEmptyLogs(userId, timezone, now);
  const log = await prisma.fitnessWorkoutLog.create({
    data: {
      userId,
      localDate: utcMidnightOf(date.value),
      createdAt: now,
      ...(from && {
        workoutId: from.id,
        workoutName: from.name,
        exercises: {
          create: from.exerciseIds.map((exerciseId, position) => ({ exerciseId, position })),
        },
      }),
    },
    select: { id: true },
  });
  return { ok: true, logId: log.id };
}

export async function getPreviousSets(
  userId: string,
  logId: string,
  exerciseIds: string[],
): Promise<Record<string, PreviousSet[]> | null> {
  const wanted = [...new Set(exerciseIds)];
  const [log, owned] = await Promise.all([
    prisma.fitnessWorkoutLog.findFirst({ where: { id: logId, userId }, select: { id: true } }),
    prisma.fitnessExercise.count({ where: { id: { in: wanted }, userId } }),
  ]);
  if (!log || owned !== wanted.length) return null;

  const result: Record<string, PreviousSet[]> = Object.fromEntries(
    wanted.map((exerciseId) => [exerciseId, []]),
  );
  if (wanted.length === 0) return result;

  const pairs = await prisma.fitnessSet.findMany({
    where: {
      exerciseId: { in: wanted },
      log: { userId, id: { not: logId } },
    },
    distinct: ["exerciseId", "logId"],
    select: { exerciseId: true, logId: true, log: { select: { localDate: true, createdAt: true } } },
  });
  const latest = latestLogPerExercise(
    pairs.map((pair) => ({
      exerciseId: pair.exerciseId,
      logId: pair.logId,
      localDate: dayOfUtcMidnight(pair.log.localDate),
      createdAt: pair.log.createdAt,
    })),
  );
  if (latest.size === 0) return result;

  const sets = await prisma.fitnessSet.findMany({
    where: { OR: [...latest].map(([exerciseId, sourceLogId]) => ({ exerciseId, logId: sourceLogId })) },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { exerciseId: true, weight: true, reps: true },
  });
  for (const set of sets) {
    result[set.exerciseId].push({ weight: set.weight.toNumber(), reps: set.reps });
  }
  return result;
}

export async function getLog(userId: string, logId: string): Promise<LogDetail | null> {
  if (!isId(logId)) return null;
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
    date: dayOfUtcMidnight(log.localDate),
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

export async function addExerciseToLog(
  userId: string,
  logId: string,
  exerciseId: string,
): Promise<AddExerciseResult> {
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
    data: [{ userId, logId, exerciseId, position }],
    skipDuplicates: true,
  });
  const previous = await getPreviousSets(userId, logId, [exerciseId]);
  return { ok: true, previous: previous?.[exerciseId] ?? [] };
}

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
    data: { userId, logId, exerciseId, ...parsed.value },
    select: { id: true },
  });
  return { ok: true, setId: set.id };
}

export async function deleteSet(userId: string, setId: string): Promise<ActionResult> {
  const { count } = await prisma.fitnessSet.deleteMany({ where: { id: setId, log: { userId } } });
  return count > 0 ? { ok: true } : SET_NOT_FOUND;
}

export async function deleteLog(userId: string, logId: string): Promise<ActionResult> {
  const { count } = await prisma.fitnessWorkoutLog.deleteMany({ where: { id: logId, userId } });
  return count > 0 ? { ok: true } : LOG_NOT_FOUND;
}

export async function openLogPage(userId: string, now: Date = new Date()): Promise<LogPageData> {
  const { timezone } = await getProfile(userId);
  await deleteStaleEmptyLogs(userId, timezone, now);

  const include = {
    exercises: { orderBy: [{ position: "asc" as const }], include: { exercise: true } },
    sets: { select: { exerciseId: true } },
  };
  const [inProgress, recent] = await Promise.all([
    prisma.fitnessWorkoutLog.findMany({
      where: { userId, ...NO_TICKED_SETS },
      orderBy: { createdAt: "asc" },
      include,
    }),
    prisma.fitnessWorkoutLog.findMany({
      where: { userId, ...HAS_TICKED_SETS },
      orderBy: [{ localDate: "desc" }, { createdAt: "desc" }],
      take: RECENT_LOG_LIMIT,
      include,
    }),
  ]);

  const summarise = (log: (typeof recent)[number]): LogSummary => {
    const used = new Set(log.sets.map((set) => set.exerciseId));
    return {
      id: log.id,
      date: dayOfUtcMidnight(log.localDate),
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
