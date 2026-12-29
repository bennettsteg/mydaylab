import { prisma } from "@/lib/db";
import { getProfile } from "@/lib/profile/profile";
import { localDate } from "@/lib/time";

import { daysAgoLabel, daysSince, weekOf } from "./dates";

/**
 * The Fitness Dashboard's read model. Every query carries the acting user's id (Logs and
 * Exercises directly, Sets through their Log). A Workout Log with no ticked Set is not history, so
 * it counts for nothing here, neither as the last workout nor in the week's count.
 */

export interface LastWorkout {
  id: string;
  /** The Log's stored local day, `YYYY-MM-DD`. */
  date: string;
  /** Whole days from `date` to the Account's today; negative if the timezone moved behind it. */
  daysAgo: number;
  /** "Today", "Yesterday", "3 days ago". */
  daysAgoLabel: string;
  /** The Workout it was started from, as it was named then. */
  workoutName: string | null;
  /** The Exercises that have ticked Sets in it, in the Log's order. */
  exerciseNames: string[];
  setCount: number;
}

export interface FitnessDashboard {
  /** Today's local date in the Account's timezone, `YYYY-MM-DD`. */
  today: string;
  timeZone: string;
  lastWorkout: LastWorkout | null;
  /** Logs with ticked Sets dated in the current Monday-Sunday week. */
  weekCount: number;
  /** At least one Exercise that isn't archived. */
  hasExercises: boolean;
  hasWorkouts: boolean;
}

const dateOnly = (value: Date) => value.toISOString().slice(0, 10);
const storedDate = (day: string) => new Date(`${day}T00:00:00Z`);

export async function getFitnessDashboard(
  userId: string,
  now: Date = new Date(),
): Promise<FitnessDashboard> {
  const { timezone } = await getProfile(userId);
  const today = localDate(now, timezone);
  const week = weekOf(now, timezone);

  const [last, weekCount, exerciseCount, workoutCount] = await Promise.all([
    prisma.fitnessWorkoutLog.findFirst({
      where: { userId, sets: { some: {} } },
      orderBy: [{ localDate: "desc" }, { createdAt: "desc" }],
      include: {
        exercises: { orderBy: [{ position: "asc" }], include: { exercise: true } },
        sets: { select: { exerciseId: true } },
      },
    }),
    prisma.fitnessWorkoutLog.count({
      where: {
        userId,
        sets: { some: {} },
        localDate: { gte: storedDate(week.start), lte: storedDate(week.end) },
      },
    }),
    prisma.fitnessExercise.count({ where: { userId, archivedAt: null } }),
    prisma.fitnessWorkout.count({ where: { userId } }),
  ]);

  let lastWorkout: LastWorkout | null = null;
  if (last) {
    const date = dateOnly(last.localDate);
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
    hasExercises: exerciseCount > 0,
    hasWorkouts: workoutCount > 0,
  };
}
