import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import FitnessDashboardPage from "@/app/fitness/page";
import FitnessLogPage from "@/app/fitness/log/page";
import FitnessLogDetailPage from "@/app/fitness/log/[logId]/page";
import { prisma } from "@/lib/db";
import { getFitnessDashboard } from "@/lib/fitness/dashboard/store";
import { getLogDay, getLogMonth } from "@/lib/fitness/calendar/store";
import { deleteExercise, updateExercise } from "@/lib/fitness/exercises/store";
import { getLog, openLogPage } from "@/lib/fitness/logs/store";
import {
  addExerciseToLog,
  deleteLog,
  deleteSet,
  getPreviousSets,
  removeExerciseFromLog,
  saveSet,
  startLog,
} from "@/server-actions/fitness/log-actions";

// Live-database tests that one account can't reach another's Workout Logs, Log Exercises or Sets,
// through the server actions and the pages themselves. Two accounts, A (the owner of what is
// attacked) and B. Only the session is stood in for: session.integration.test.ts proves who
// requireUserId() answers with. Grows with each Fitness area; the final pass is ticket #55.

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

let aLog: string; // A's Log, with A's exercise and one ticked Set
let aExercise: string;
let aSet: string;
let bLog: string; // B's Log, with B's exercise and one ticked Set
let bExercise: string;
let bSet: string;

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
    data: { logId: log.id, exerciseId: exercise.id, position: 0, weight: 50, reps: 10 },
  });
  return { exercise: exercise.id, log: log.id, set: set.id };
}

/** Everything of an account's Fitness logging, for "nothing changed". */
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

// Server action arguments are whatever the client sends, whatever their TypeScript types say.
const CRAFTED = [undefined, null, {}, { not: "" }, ""] as unknown as string[];

describe("an id that isn't a string, anywhere an action takes one", () => {
  beforeEach(() => actAs(A));

  it.each(CRAFTED)("%j as a Log id matches none of the caller's own Logs", async (crafted) => {
    const before = await everything(A);
    expect(await addExerciseToLog(crafted, aExercise)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await removeExerciseFromLog(crafted, aExercise)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await saveSet(crafted, aExercise, { weight: 1, reps: 1, position: 0 })).toEqual(
      LOG_OR_EXERCISE_GONE,
    );
    expect(await deleteLog(crafted)).toEqual(LOG_GONE);
    expect(await everything(A)).toEqual(before);
  });

  it.each(CRAFTED)("%j as an Exercise id matches none of the caller's own", async (crafted) => {
    const before = await everything(A);
    expect(await addExerciseToLog(aLog, crafted)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await removeExerciseFromLog(aLog, crafted)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await saveSet(aLog, crafted, { weight: 1, reps: 1, position: 0 })).toEqual(
      LOG_OR_EXERCISE_GONE,
    );
    expect(await everything(A)).toEqual(before);
  });

  it.each(CRAFTED)("%j as a Set id matches none of the caller's own Sets", async (crafted) => {
    const before = await everything(A);
    expect(await deleteSet(crafted)).toEqual(SET_GONE);
    expect(await everything(A)).toEqual(before);
  });

  it("a crafted Set input saves nothing", async () => {
    const before = await everything(A);
    for (const crafted of CRAFTED) {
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
    // B's own Exercise into A's Log, and A's Log id with no such Exercise.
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
    // A's Exercise isn't in B's Log, and B's Log can't be given it.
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
    // B's own Exercise has a Set (built above), so its unit is locked.
    expect(await updateExercise(B, bExercise, { name: "Bravo Press", unit: "LB" })).toEqual({
      ok: false,
      error: expect.stringContaining("locked"),
    });
    // Without it, A's Set (which still exists) doesn't keep B's Exercise locked.
    await prisma.fitnessSet.delete({ where: { id: bSet } });
    expect(await updateExercise(B, bExercise, { name: "Bravo Press", unit: "LB" })).toEqual({
      ok: true,
    });
    // Another account's Exercise id, whatever Sets it has, isn't the caller's to delete.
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

  it("copies only the caller's own Exercises, even from a Workout row that names another's", async () => {
    // The database doesn't stop a Workout holding another account's Exercise; the read does.
    const mixed = await workoutOf(B, "Mixed", [bExercise, aExercise]);

    const result = await startLog({ workoutId: mixed });
    if (!result.ok) throw new Error(result.error);

    const exercises = await prisma.fitnessLogExercise.findMany({ where: { logId: result.logId } });
    expect(exercises.map((e) => e.exerciseId)).toEqual([bExercise]);
  });

  it("never lets another account's history, or its Exercise or Log ids, reach Previous", async () => {
    const before = await everything(A);
    // B's own Exercise, with A's Set of "Alpha Press" never in it.
    expect(await getPreviousSets(bLog, bExercise)).toEqual({
      ok: true,
      previous: [],
    });
    // A's Log and Exercise ids answer as nonexistent, whatever the combination.
    expect(await getPreviousSets(aLog, aExercise)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await getPreviousSets(aLog, bExercise)).toEqual(LOG_OR_EXERCISE_GONE);
    expect(await getPreviousSets(bLog, aExercise)).toEqual(LOG_OR_EXERCISE_GONE);
    for (const crafted of CRAFTED) {
      expect(await getPreviousSets(crafted, bExercise)).toEqual(LOG_OR_EXERCISE_GONE);
      expect(await getPreviousSets(bLog, crafted)).toEqual(LOG_OR_EXERCISE_GONE);
    }
    expect(await everything(A)).toEqual(before);
  });

  it("is still the owner's: Previous comes from their own earlier Log", async () => {
    actAs(A);
    const result = await startLog({ date: "2026-12-29" });
    if (!result.ok) throw new Error(result.error);
    await addExerciseToLog(result.logId, aExercise);
    expect(await getPreviousSets(result.logId, aExercise)).toEqual({
      ok: true,
      previous: [{ weight: 50, reps: 10 }],
    });
  });

  it("shows only the caller's own Workouts on the Log page and own history in the logging page", async () => {
    await workoutOf(A, "Alpha day", [aExercise]);
    await workoutOf(B, "Bravo day", [bExercise]);

    const list = JSON.stringify(await FitnessLogPage({ searchParams: Promise.resolve({}) }));
    expect(list).toContain("Bravo day");
    expect(list).not.toContain("Alpha day");

    // B's new Log must be prefilled from B's own Set (50 x 10 exists in both accounts' history,
    // so give A's a distinct weight and check it can't appear).
    await prisma.fitnessSet.update({ where: { id: aSet }, data: { weight: 77.5 } });
    const result = await startLog({ date: "2026-12-29" });
    if (!result.ok) throw new Error(result.error);
    await addExerciseToLog(result.logId, bExercise);
    const page = JSON.stringify(
      await FitnessLogDetailPage({ params: Promise.resolve({ logId: result.logId }) }),
    );
    expect(page).toContain("Bravo Press");
    expect(page).not.toContain("77.5");
  });
});

// A page is an async function returning elements; everything it hands to the browser is in
// their props, so the serialised tree is what the account gets to see.
describe("what an account's pages show", () => {
  it("lists only its own Logs on the Log page, and cleans up only its own empty Logs", async () => {
    const staleEmptyA = await prisma.fitnessWorkoutLog.create({
      data: { userId: A, localDate: new Date("2026-01-01T00:00:00Z"), createdAt: new Date("2026-01-01T12:00:00Z") },
    });

    const html = JSON.stringify(await FitnessLogPage({ searchParams: Promise.resolve({}) }));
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
    const own = JSON.stringify(await FitnessLogDetailPage({ params: Promise.resolve({ logId: bLog }) }));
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
  // build() dates both accounts' Logs 2026-12-20, each with one ticked Set.
  it("marks and shows only the caller's own days, though both accounts logged the same day", async () => {
    await prisma.fitnessWorkoutLog.create({
      data: { userId: A, localDate: new Date("2026-12-21T00:00:00Z") }, // empty: not a day
    });
    const aSecond = await prisma.fitnessWorkoutLog.create({
      data: { userId: A, localDate: new Date("2026-12-22T00:00:00Z") },
    });
    await prisma.fitnessSet.create({
      data: { logId: aSecond.id, exerciseId: aExercise, position: 0, weight: 80, reps: 3 },
    });

    expect((await getLogMonth(B, { year: 2026, month: 12 })).days).toEqual([
      { date: "2026-12-20", logCount: 1 },
    ]);
    const day = await getLogDay(B, "2026-12-20");
    expect(day.map((log) => log.id)).toEqual([bLog]);
    expect(JSON.stringify(day)).not.toContain(aExercise);
    // A's other day is quiet for B, whatever A has on it.
    expect(await getLogDay(B, "2026-12-22")).toEqual([]);

    expect((await getLogMonth(A, { year: 2026, month: 12 })).days.map((d) => d.date)).toEqual([
      "2026-12-20",
      "2026-12-22",
    ]);
  });

  it("shows only the caller's Logs for a picked day on the Log page", async () => {
    const html = JSON.stringify(
      await FitnessLogPage({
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
      const html = JSON.stringify(
        await FitnessLogPage({
          searchParams: Promise.resolve({ month: crafted, day: crafted } as never),
        }),
      );
      expect(html).not.toContain(aLog);
    }
    actAs(A);
    for (const crafted of [undefined, null, {}, { not: "" }] as never[]) {
      expect(await getLogDay(A, crafted)).toEqual([]);
      expect((await getLogMonth(A, crafted)).days).toEqual([]);
    }
  });
});

describe("what the Fitness Dashboard shows", () => {
  it("is built from the caller's own Logs, Exercises and Workouts only", async () => {
    const html = JSON.stringify(await FitnessDashboardPage());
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
    // The week of both accounts' Logs, which are dated Sun 20 Dec.
    const now = new Date("2026-12-20T18:00:00Z");
    const mine = await getFitnessDashboard(B, now);
    expect(mine).toMatchObject({ hasExercises: true, hasWorkouts: true, weekCount: 1 });
    expect(mine.lastWorkout).toMatchObject({ id: bLog, exerciseNames: ["Bravo Press"] });

    // A still has an Exercise and a Log with a Set; once B has none, none of A's shows for B.
    await prisma.fitnessWorkoutLog.deleteMany({ where: { userId: B } });
    await prisma.fitnessWorkout.deleteMany({ where: { userId: B } });
    await prisma.fitnessExercise.deleteMany({ where: { userId: B } });
    expect(await getFitnessDashboard(B, now)).toMatchObject({
      lastWorkout: null,
      weekCount: 0,
      hasExercises: false,
      hasWorkouts: false,
    });
    expect((await getFitnessDashboard(A, now)).lastWorkout).toMatchObject({ id: aLog });
  });
});

describe("opening a Log by id", () => {
  it("getLog answers another account's Log, an unknown one and a crafted one with null", async () => {
    expect(await getLog(B, aLog)).toBeNull();
    expect(await getLog(B, `no-such-id-${RUN}`)).toBeNull();
    for (const crafted of CRAFTED) {
      expect(await getLog(B, crafted)).toBeNull();
    }
    expect((await getLog(B, bLog))?.exercises.map((e) => e.exerciseId)).toEqual([bExercise]);
    expect((await getLog(A, aLog))?.id).toBe(aLog);
  });
});
