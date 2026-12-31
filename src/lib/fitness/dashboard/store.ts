import { prisma } from "@/lib/db";
import { dayOfUtcMidnight, type LocalDate, localDate, utcMidnightOf, weekOf } from "@/lib/time";
import { exerciseNamesAndSetCount } from "@/lib/fitness/logs/detail";
import { HAS_TICKED_SETS } from "@/lib/fitness/shared";
import { listWorkouts } from "@/lib/fitness/workouts/store";
import { getProfile } from "@/lib/profile/profile";

import { daysAgoLabel, daysSince, exerciseSummary, type WeekDot, weekDots } from "./dates";

export interface LastWorkout {
  id: string;
  date: LocalDate;
  daysAgo: number;
  daysAgoLabel: string;
  workoutName: string | null;
  exerciseNames: string[];
  setCount: number;
}

/** A Workout the Dashboard can start a Log from in one tap. */
export interface StartableWorkout {
  id: string;
  name: string;
  exerciseCount: number;
  /** The first Exercise names, then "+N". */
  summary: string;
  /** When a Log with Sets was last made from it ("3 days ago"); null if never. */
  lastDoneLabel: string | null;
}

export interface FitnessDashboard {
  today: LocalDate;
  timeZone: string;
  lastWorkout: LastWorkout | null;
  weekCount: number;
  /** The current Monday-to-Sunday week, one entry per day. */
  weekDays: WeekDot[];
  /** The Account's Workouts, by name. */
  workouts: StartableWorkout[];
  hasActiveExercises: boolean;
  hasWorkouts: boolean;
}

export async function getFitnessDashboard(
  userId: string,
  now: Date = new Date(),
): Promise<FitnessDashboard> {
  const { timezone } = await getProfile(userId);
  const today = localDate(now, timezone);
  const week = weekOf(now, timezone);

  const [last, weekLogs, activeExerciseCount, workoutRows, lastDoneByWorkout] = await Promise.all([
    prisma.fitnessWorkoutLog.findFirst({
      where: { userId, ...HAS_TICKED_SETS },
      orderBy: [{ localDate: "desc" }, { createdAt: "desc" }],
      include: {
        exercises: { orderBy: [{ position: "asc" }], include: { exercise: true } },
        sets: { select: { exerciseId: true } },
      },
    }),
    prisma.fitnessWorkoutLog.findMany({
      where: {
        userId,
        ...HAS_TICKED_SETS,
        localDate: { gte: utcMidnightOf(week.start), lte: utcMidnightOf(week.end) },
      },
      select: { localDate: true },
    }),
    prisma.fitnessExercise.count({ where: { userId, archivedAt: null } }),
    listWorkouts(userId),
    prisma.fitnessWorkoutLog.groupBy({
      by: ["workoutId"],
      where: { userId, workoutId: { not: null }, ...HAS_TICKED_SETS },
      _max: { localDate: true },
    }),
  ]);

  let lastWorkout: LastWorkout | null = null;
  if (last) {
    const date = dayOfUtcMidnight(last.localDate);
    const daysAgo = daysSince(date, today);
    lastWorkout = {
      id: last.id,
      date,
      daysAgo,
      daysAgoLabel: daysAgoLabel(daysAgo),
      workoutName: last.workoutName,
      ...exerciseNamesAndSetCount(last),
    };
  }

  const lastDone = new Map<string, LocalDate>();
  for (const row of lastDoneByWorkout) {
    if (row.workoutId && row._max.localDate) {
      lastDone.set(row.workoutId, dayOfUtcMidnight(row._max.localDate));
    }
  }

  const workouts: StartableWorkout[] = workoutRows.map((workout) => {
    const done = lastDone.get(workout.id);
    return {
      id: workout.id,
      name: workout.name,
      exerciseCount: workout.exercises.length,
      summary: exerciseSummary(workout.exercises.map((exercise) => exercise.name)),
      lastDoneLabel: done ? daysAgoLabel(daysSince(done, today)) : null,
    };
  });

  return {
    today,
    timeZone: timezone,
    lastWorkout,
    weekCount: weekLogs.length,
    weekDays: weekDots(
      week,
      today,
      weekLogs.map((log) => dayOfUtcMidnight(log.localDate)),
    ),
    workouts,
    hasActiveExercises: activeExerciseCount > 0,
    hasWorkouts: workouts.length > 0,
  };
}
