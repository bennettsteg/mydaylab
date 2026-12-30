import { prisma } from "@/lib/db";
import { dayOfUtcMidnight, utcMidnightOf } from "@/lib/fitness/plainDay";
import { HAS_TICKED_SETS } from "@/lib/fitness/shared";
import { getProfile } from "@/lib/profile/profile";
import { localDate } from "@/lib/time";

import { daysAgoLabel, daysSince, weekOf } from "./dates";

export interface LastWorkout {
  id: string;
  date: string;
  daysAgo: number;
  daysAgoLabel: string;
  workoutName: string | null;
  exerciseNames: string[];
  setCount: number;
}

export interface FitnessDashboard {
  today: string;
  timeZone: string;
  lastWorkout: LastWorkout | null;
  weekCount: number;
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

  const [last, weekCount, activeExerciseCount, workoutCount] = await Promise.all([
    prisma.fitnessWorkoutLog.findFirst({
      where: { userId, ...HAS_TICKED_SETS },
      orderBy: [{ localDate: "desc" }, { createdAt: "desc" }],
      include: {
        exercises: { orderBy: [{ position: "asc" }], include: { exercise: true } },
        sets: { select: { exerciseId: true } },
      },
    }),
    prisma.fitnessWorkoutLog.count({
      where: {
        userId,
        ...HAS_TICKED_SETS,
        localDate: { gte: utcMidnightOf(week.start), lte: utcMidnightOf(week.end) },
      },
    }),
    prisma.fitnessExercise.count({ where: { userId, archivedAt: null } }),
    prisma.fitnessWorkout.count({ where: { userId } }),
  ]);

  let lastWorkout: LastWorkout | null = null;
  if (last) {
    const date = dayOfUtcMidnight(last.localDate);
    const used = new Set(last.sets.map((set) => set.exerciseId));
    const daysAgo = daysSince(date, today);
    lastWorkout = {
      id: last.id,
      date,
      daysAgo,
      daysAgoLabel: daysAgoLabel(daysAgo),
      workoutName: last.workoutName,
      exerciseNames: last.exercises
        .filter((entry) => used.has(entry.exerciseId))
        .map((entry) => entry.exercise.name),
      setCount: last.sets.length,
    };
  }

  return {
    today,
    timeZone: timezone,
    lastWorkout,
    weekCount,
    hasActiveExercises: activeExerciseCount > 0,
    hasWorkouts: workoutCount > 0,
  };
}
