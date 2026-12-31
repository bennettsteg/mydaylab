import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import FitnessDashboardPage from "@/app/fitness/page";
import FitnessLogPage from "@/app/fitness/log/page";
import FitnessLogDetailPage from "@/app/fitness/log/[logId]/page";
import { prisma } from "@/lib/db";
import { asId, type Id } from "@/lib/ids";
import { logsInWeek } from "@/lib/fitness/dashboard/dates";
import { getFitnessDashboard } from "@/lib/fitness/dashboard/store";
import { getLogDay, getLogMonth } from "@/lib/fitness/calendar/store";
import { deleteExercise, updateExercise } from "@/lib/fitness/exercises/store";
import { getLog, getPreviousSets, openLogPage } from "@/lib/fitness/logs/store";
import { NON_ID_VALUES, serialisedPage } from "@/lib/fitness/testing";
import {
  addExerciseToLog,
  deleteLog,
  deleteSet,
  removeExerciseFromLog,
  saveSet,
  startLog,
} from "@/server-actions/fitness/log-actions";
import { asLocalDate } from "@/lib/time";

const acting = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/session", () => ({ requireUserId: async () => acting.userId }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const RUN = `${process.pid}-${Date.now()}`;
const A = `fitness-log-isolation-a-${RUN}`;
const B = `fitness-log-isolation-b-${RUN}`;

const LOG_GONE = { ok: false, error: "That workout log no longer exists." };
const LOG_OR_EXERCISE_GONE = { ok: false, error: "That log or exercise no longer exists." };
const SET_GONE = { ok: false, error: "That set no longer exists." };

let aLog: Id;
let aExercise: Id;
let aSet: Id;
let bLog: Id;
let bExercise: Id;
let bSet: Id;

const actAs = (userId: string) => {
  acting.userId = userId;
};

async function build(userId: string, name: string) {
  const exercise = await prisma.fitnessExercise.create({ data: { userId, name } });
  const log = await prisma.fitnessWorkoutLog.create({
    data: {
      userId,
      localDate: new Date("2026-12-20T00:00:00Z"),
      exercises: { create: { exerciseId: exercise.id, position: 0 } },
    },
  });
  const set = await prisma.fitnessSet.create({
    data: { userId, logId: log.id, exerciseId: exercise.id, position: 0, weight: 50, reps: 10 },
  });
  return { exercise: asId(exercise.id), log: asId(log.id), set: asId(set.id) };
}

const everything = async (userId: string) => ({
  logs: await prisma.fitnessWorkoutLog.findMany({ where: { userId }, orderBy: { id: "asc" } }),
  logExercises: await prisma.fitnessLogExercise.findMany({
    where: { log: { userId } },
    orderBy: { id: "asc" },
  }),
  sets: await prisma.fitnessSet.findMany({ where: { log: { userId } }, orderBy: { id: "asc" } }),
  exercises: await prisma.fitnessExercise.findMany({ where: { userId }, orderBy: { id: "asc" } }),
});

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.user.createMany({ data: [{ id: A }, { id: B }] });
  ({ exercise: aExercise, log: aLog, set: aSet } = await build(A, "Alpha Press"));
  ({ exercise: bExercise, log: bLog, set: bSet } = await build(B, "Bravo Press"));
  actAs(B);
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.$disconnect();
});


describe("an id that isn't a string, anywhere an action takes one", () => {
  beforeEach(() => actAs(A));

  it.each(NON_ID_VALUES)("%j as a Log id matches none of the caller's own Logs", async (crafted) => {
    const before = await everything(A);
    expect(await addExerciseToLog(crafted, aExercise)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await removeExerciseFromLog(crafted, aExercise)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await saveSet(crafted, aExercise, { weight: 1, reps: 1, position: 0 })).toEqual(
      LOG_OR_EXERCISE_GONE,
    );
    expect(await deleteLog(crafted)).toEqual(LOG_GONE);
    expect(await everything(A)).toEqual(before);
  });

  it.each(NON_ID_VALUES)("%j as an Exercise id matches none of the caller's own", async (crafted) => {
    const before = await everything(A);
    expect(await addExerciseToLog(aLog, crafted)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await removeExerciseFromLog(aLog, crafted)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await saveSet(aLog, crafted, { weight: 1, reps: 1, position: 0 })).toEqual(
      LOG_OR_EXERCISE_GONE,
    );
    expect(await everything(A)).toEqual(before);
  });

  it.each(NON_ID_VALUES)("%j as a Set id matches none of the caller's own Sets", async (crafted) => {
    const before = await everything(A);
    expect(await deleteSet(crafted)).toEqual(SET_GONE);
    expect(await everything(A)).toEqual(before);
  });

  it("a crafted Set input saves nothing", async () => {
    const before = await everything(A);
    for (const crafted of NON_ID_VALUES) {
      const result = await saveSet(aLog, aExercise, crafted as never);
      expect(result.ok).toBe(false);
    }
    expect(await saveSet(aLog, aExercise, { weight: { not: "" }, reps: {}, position: 0 } as never))
      .toMatchObject({ ok: false });
    expect(await everything(A)).toEqual(before);
  });
});

describe("another account's Log, Exercise or Set, by id", () => {
  it("can't have an Exercise added to its Log", async () => {
    const before = await everything(A);
    expect(await addExerciseToLog(aLog, bExercise)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await addExerciseToLog(aLog, aExercise)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await everything(A)).toEqual(before);
  });

  it("can't have an Exercise taken out of its Log", async () => {
    const before = await everything(A);
    expect(await removeExerciseFromLog(aLog, aExercise)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await everything(A)).toEqual(before);
  });

  it("can't be given a Set, and its Exercise can't be ticked into the caller's own Log", async () => {
    const before = await everything(A);
    const mine = await everything(B);
    const set = { weight: 60, reps: 5, position: 1 };

    expect(await saveSet(aLog, aExercise, set)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await addExerciseToLog(bLog, aExercise)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await saveSet(bLog, aExercise, set)).toEqual(LOG_OR_EXERCISE_GONE);

    expect(await everything(A)).toEqual(before);
    expect(await everything(B)).toEqual(mine);
  });

  it("can't have a Set deleted", async () => {
    const before = await everything(A);
    expect(await deleteSet(aSet)).toEqual(SET_GONE);
    expect(await everything(A)).toEqual(before);
  });

  it("can't be deleted, and a Log id that never existed answers the same way", async () => {
    const before = await everything(A);
    expect(await deleteLog(aLog)).toEqual(LOG_GONE);
    expect(await deleteLog(`no-such-id-${RUN}`)).toEqual(LOG_GONE);
    expect(await deleteSet(`no-such-id-${RUN}`)).toEqual(SET_GONE);
    expect(await everything(A)).toEqual(before);
  });

  it("is still the owner's to change", async () => {
    actAs(A);
    expect(await saveSet(aLog, aExercise, { weight: 60, reps: 5, position: 1 })).toMatchObject({
      ok: true,
    });
    expect(await deleteSet(aSet)).toEqual({ ok: true });
    expect(await removeExerciseFromLog(aLog, aExercise)).toEqual({ ok: true });
    expect(await deleteLog(aLog)).toEqual({ ok: true });
    expect((await everything(A)).logs).toEqual([]);
    expect((await everything(B)).logs).toHaveLength(1);
    expect(await prisma.fitnessSet.findUnique({ where: { id: bSet } })).not.toBeNull();
  });
});

describe("another account's id inside the input", () => {
  it("ignores a userId, a logId and an id in a Set or a start, so nothing can be planted", async () => {
    const before = await everything(A);
    await startLog({ date: "2026-12-01", userId: A } as never);
    await saveSet(bLog, bExercise, {
      weight: 70,
      reps: 4,
      position: 1,
      userId: A,
      logId: aLog,
      exerciseId: aExercise,
    } as never);

    expect(await everything(A)).toEqual(before);
    expect(await prisma.fitnessWorkoutLog.count({ where: { userId: B } })).toBe(2);
    const planted = await prisma.fitnessSet.findMany({ where: { logId: bLog, weight: 70 } });
    expect(planted).toHaveLength(1);
    expect(planted[0].exerciseId).toBe(bExercise);
  });
});

describe("the Exercise rules never see another account's Sets", () => {
  it("doesn't lock the unit or refuse deleting because of someone else's Set", async () => {
    expect(await updateExercise(B, bExercise, { name: "Bravo Press", unit: "LB" })).toEqual({
      ok: false,
      error: expect.stringContaining("locked"),
    });
    await prisma.fitnessSet.delete({ where: { id: bSet } });
    expect(await updateExercise(B, bExercise, { name: "Bravo Press", unit: "LB" })).toEqual({
      ok: true,
    });
    expect(await deleteExercise(B, aExercise)).toEqual({
      ok: false,
      error: "That exercise no longer exists.",
    });
    expect(await prisma.fitnessExercise.count({ where: { id: aExercise } })).toBe(1);
  });
});

describe("starting from a Workout, and prefill", () => {
  const WORKOUT_GONE = { ok: false, error: "That workout no longer exists." };

  const workoutOf = async (userId: string, name: string, exerciseIds: string[]) =>
    (
      await prisma.fitnessWorkout.create({
        data: {
          userId,
          name,
          exercises: { create: exerciseIds.map((exerciseId, position) => ({ exerciseId, position })) },
        },
      })
    ).id;

  it("can't start a Log from another account's Workout, or from a crafted id", async () => {
    const aWorkout = await workoutOf(A, "Alpha day", [aExercise]);
    const before = await everything(B);
    const logsBefore = await prisma.fitnessWorkoutLog.count({ where: { userId: A } });

    expect(await startLog({ workoutId: aWorkout })).toEqual(WORKOUT_GONE);
    for (const crafted of ["", {}, { not: "" }, 0]) {
      expect(await startLog({ workoutId: crafted } as never)).toEqual(WORKOUT_GONE);
    }
    expect(await everything(B)).toEqual(before);
    expect(await prisma.fitnessWorkoutLog.count({ where: { userId: A } })).toBe(logsBefore);
  });

  it("never lets another account's history, or its Exercise or Log ids, reach Previous", async () => {
    const before = await everything(A);
    expect(await addExerciseToLog(bLog, bExercise)).toEqual({ ok: true, previous: [] });
    expect(await getPreviousSets(B, bLog, [bExercise])).toEqual({ [bExercise]: [] });
    expect(await getPreviousSets(B, aLog, [bExercise])).toBeNull();
    expect(await getPreviousSets(B, bLog, [aExercise])).toBeNull();
    expect(await getPreviousSets(B, bLog, [bExercise, aExercise])).toBeNull();
    expect(await everything(A)).toEqual(before);
  });

  it("is still the owner's: Previous comes from their own earlier Log", async () => {
    actAs(A);
    const result = await startLog({ date: "2026-12-29" });
    if (!result.ok) throw new Error(result.error);
    expect(await addExerciseToLog(result.logId, aExercise)).toEqual({
      ok: true,
      previous: [{ weight: 50, reps: 10 }],
    });
  });

  it("shows only the caller's own Workouts on the Log page and own history in the logging page", async () => {
    await workoutOf(A, "Alpha day", [aExercise]);
    await workoutOf(B, "Bravo day", [bExercise]);

    const list = await serialisedPage(FitnessLogPage({ searchParams: Promise.resolve({}) }));
    expect(list).toContain("Bravo day");
    expect(list).not.toContain("Alpha day");

    await prisma.fitnessSet.update({ where: { id: aSet }, data: { weight: 77.5 } });
    const result = await startLog({ date: "2026-12-29" });
    if (!result.ok) throw new Error(result.error);
    await addExerciseToLog(result.logId, bExercise);
    const page = await serialisedPage(
      FitnessLogDetailPage({ params: Promise.resolve({ logId: result.logId }) }),
    );
    expect(page).toContain("Bravo Press");
    expect(page).not.toContain("77.5");
  });
});

describe("what an account's pages show", () => {
  it("lists only its own Logs on the Log page, and cleans up only its own empty Logs", async () => {
    const staleEmptyA = await prisma.fitnessWorkoutLog.create({
      data: { userId: A, localDate: new Date("2026-01-01T00:00:00Z"), createdAt: new Date("2026-01-01T12:00:00Z") },
    });

    const html = await serialisedPage(FitnessLogPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain(bLog);
    expect(html).toContain("Bravo Press");
    expect(html).not.toContain(aLog);
    expect(html).not.toContain("Alpha");
    expect(await prisma.fitnessWorkoutLog.findUnique({ where: { id: staleEmptyA.id } })).not.toBeNull();
    expect((await openLogPage(A)).recent.map((log) => log.id)).toEqual([aLog]);
  });

  it("starting a Log cleans up only the caller's own stale empty Logs", async () => {
    const stale = {
      localDate: new Date("2026-01-01T00:00:00Z"),
      createdAt: new Date("2026-01-01T12:00:00Z"),
    };
    const staleEmptyA = await prisma.fitnessWorkoutLog.create({ data: { userId: A, ...stale } });
    const staleEmptyB = await prisma.fitnessWorkoutLog.create({ data: { userId: B, ...stale } });

    expect(await startLog({})).toMatchObject({ ok: true });

    expect(await prisma.fitnessWorkoutLog.findUnique({ where: { id: staleEmptyB.id } })).toBeNull();
    expect(await prisma.fitnessWorkoutLog.findUnique({ where: { id: staleEmptyA.id } })).not.toBeNull();
    expect(await prisma.fitnessWorkoutLog.findUnique({ where: { id: aLog } })).not.toBeNull();
  });

  it("opens only its own Log on the logging page; another account's id is a 404", async () => {
    const own = await serialisedPage(FitnessLogDetailPage({ params: Promise.resolve({ logId: bLog }) }));
    expect(own).toContain("Bravo Press");
    expect(own).not.toContain("Alpha");

    await expect(
      FitnessLogDetailPage({ params: Promise.resolve({ logId: aLog }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(
      FitnessLogDetailPage({ params: Promise.resolve({ logId: "" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("the Log calendar", () => {
  it("marks and shows only the caller's own days, though both accounts logged the same day", async () => {
    await prisma.fitnessWorkoutLog.create({
      data: { userId: A, localDate: new Date("2026-12-21T00:00:00Z") },
    });
    const aSecond = await prisma.fitnessWorkoutLog.create({
      data: { userId: A, localDate: new Date("2026-12-22T00:00:00Z") },
    });
    await prisma.fitnessSet.create({
      data: { userId: A, logId: aSecond.id, exerciseId: aExercise, position: 0, weight: 80, reps: 3 },
    });

    expect((await getLogMonth(B, { year: 2026, month: 12 })).days).toEqual([
      { date: "2026-12-20", logCount: 1 },
    ]);
    const day = await getLogDay(B, asLocalDate("2026-12-20"));
    expect(day.map((log) => log.id)).toEqual([bLog]);
    expect(JSON.stringify(day)).not.toContain(aExercise);
    expect(await getLogDay(B, asLocalDate("2026-12-22"))).toEqual([]);

    expect((await getLogMonth(A, { year: 2026, month: 12 })).days.map((d) => d.date)).toEqual([
      "2026-12-20",
      "2026-12-22",
    ]);
  });

  it("shows only the caller's Logs for a picked day on the Log page", async () => {
    const html = await serialisedPage(
      FitnessLogPage({
        searchParams: Promise.resolve({ month: "2026-12", day: "2026-12-20" }),
      }),
    );
    expect(html).toContain(bLog);
    expect(html).toContain("Bravo Press");
    expect(html).not.toContain(aLog);
    expect(html).not.toContain("Alpha");
  });

  it("treats a crafted month or day as none", async () => {
    for (const crafted of [{ not: "" }, [], ["2026-12-20"], "2026-12-20' OR 1=1", "x", ""]) {
      const html = await serialisedPage(
        FitnessLogPage({
          searchParams: Promise.resolve({ month: crafted, day: crafted } as never),
        }),
      );
      expect(html).not.toContain(aLog);
    }
    actAs(A);
    for (const crafted of [undefined, null, {}, { not: "" }] as never[]) {
      expect((await getLogMonth(A, crafted)).days).toEqual([]);
    }
  });
});

describe("what the Fitness Dashboard shows", () => {
  it("is built from the caller's own Logs, Exercises and Workouts only", async () => {
    const html = await serialisedPage(FitnessDashboardPage());
    expect(html).toContain(bLog);
    expect(html).toContain("Bravo Press");
    expect(html).not.toContain(aLog);
    expect(html).not.toContain("Alpha");
  });

  it("reads nothing of another account's Logs, Exercises or Workouts", async () => {
    await prisma.fitnessWorkout.create({
      data: {
        userId: B,
        name: "Bravo day",
        exercises: { create: { exerciseId: bExercise, position: 0 } },
      },
    });
    const aWorkout = await prisma.fitnessWorkout.create({
      data: {
        userId: A,
        name: "Alpha day",
        exercises: { create: { exerciseId: aExercise, position: 0 } },
      },
    });
    await prisma.fitnessWorkoutLog.update({ where: { id: aLog }, data: { workoutId: aWorkout.id } });
    const now = new Date("2026-12-20T18:00:00Z");
    const mine = await getFitnessDashboard(B, now);
    expect(mine.hasActiveExercises).toBe(true);
    expect(logsInWeek(mine.weekDays)).toBe(1);
    expect(mine.lastWorkout).toMatchObject({ id: bLog, exerciseNames: ["Bravo Press"] });
    expect(mine.workouts.map((workout) => workout.name)).toEqual(["Bravo day"]);
    expect(mine.workouts[0].lastDoneLabel).toBeNull();
    expect(JSON.stringify(mine)).not.toContain("Alpha");

    await prisma.fitnessWorkoutLog.deleteMany({ where: { userId: B } });
    await prisma.fitnessWorkout.deleteMany({ where: { userId: B } });
    await prisma.fitnessExercise.deleteMany({ where: { userId: B } });
    const empty = await getFitnessDashboard(B, now);
    expect(empty).toMatchObject({ lastWorkout: null, workouts: [], hasActiveExercises: false });
    expect(logsInWeek(empty.weekDays)).toBe(0);
    const theirs = await getFitnessDashboard(A, now);
    expect(theirs.lastWorkout).toMatchObject({ id: aLog });
    expect(theirs.workouts).toMatchObject([{ id: aWorkout.id, name: "Alpha day" }]);
    expect(theirs.workouts[0].lastDoneLabel).not.toBeNull();

    await prisma.fitnessWorkoutLog.update({ where: { id: aLog }, data: { workoutId: null } });
    await prisma.fitnessWorkout.delete({ where: { id: aWorkout.id } });
  });
});

describe("opening a Log by id", () => {
  it("getLog answers another account's Log, and an unknown one with null", async () => {
    expect(await getLog(B, aLog)).toBeNull();
    expect(await getLog(B, asId(`no-such-id-${RUN}`))).toBeNull();
    expect((await getLog(B, bLog))?.exercises.map((e) => e.exerciseId)).toEqual([bExercise]);
    expect((await getLog(A, aLog))?.id).toBe(aLog);
  });
});
