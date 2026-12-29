import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import FitnessWorkoutsPage from "@/app/fitness/workouts/page";
import { prisma } from "@/lib/db";
import { listWorkouts } from "@/lib/fitness/workouts/store";
import { archiveExercise } from "@/server-actions/fitness/exercise-actions";
import {
  createWorkout,
  deleteWorkout,
  updateWorkout,
} from "@/server-actions/fitness/workout-actions";

// Live-database tests that one account can't reach another's Fitness Workouts, through the
// server actions and the page themselves. Two accounts, A (the owner of what is attacked) and B.
// Only the session is stood in for: session.integration.test.ts proves who requireUserId()
// answers with. The final pass over every Fitness area is ticket #55.

const acting = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/session", () => ({ requireUserId: async () => acting.userId }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const RUN = `${process.pid}-${Date.now()}`;
const A = `fitness-wk-isolation-a-${RUN}`;
const B = `fitness-wk-isolation-b-${RUN}`;

const WORKOUT_NOT_FOUND = { ok: false, error: "That workout no longer exists." };
const EXERCISE_NOT_FOUND = { ok: false, error: "That exercise no longer exists." };

let aWorkout: string;
let bWorkout: string;
let aExercise: string;
let bExercise: string;

const actAs = (userId: string) => {
  acting.userId = userId;
};

const addExercise = async (userId: string, name: string) =>
  (await prisma.fitnessExercise.create({ data: { userId, name } })).id;

const addWorkout = async (userId: string, name: string, exerciseIds: string[]) => {
  const workout = await prisma.fitnessWorkout.create({
    data: {
      userId,
      name,
      exercises: { create: exerciseIds.map((exerciseId, position) => ({ exerciseId, position })) },
    },
  });
  return workout.id;
};

/** Every Workout and entry belonging to an account's Workouts, for "nothing changed". */
const everything = (userId: string) =>
  prisma.fitnessWorkout.findMany({
    where: { userId },
    include: { exercises: { orderBy: { id: "asc" } } },
    orderBy: { id: "asc" },
  });

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.user.createMany({ data: [{ id: A }, { id: B }] });
  aExercise = await addExercise(A, "Alpha Press");
  bExercise = await addExercise(B, "Bravo Press");
  aWorkout = await addWorkout(A, "Alpha Day", [aExercise]);
  bWorkout = await addWorkout(B, "Bravo Day", [bExercise]);
  actAs(B);
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.$disconnect();
});

// Server action arguments are whatever the client sends, whatever their TypeScript types say.
const CRAFTED = [undefined, null, {}, { not: "" }, ""];

// Every action that names a Workout by id.
const BY_ID = {
  updateWorkout: (id: string) => updateWorkout(id, { name: "Renamed", exerciseIds: [] }),
  deleteWorkout,
};

describe("a Workout id that isn't a string", () => {
  beforeEach(async () => {
    await addWorkout(A, "Alpha Second", []);
    actAs(A);
  });

  describe.each(Object.entries(BY_ID))("%s", (_name, act) => {
    it.each(CRAFTED)("%j matches none of the caller's own Workouts", async (crafted) => {
      const before = await everything(A);
      expect(await act(crafted as unknown as string)).toEqual(WORKOUT_NOT_FOUND);
      expect(await everything(A)).toEqual(before);
    });
  });
});

describe("another account's Workout, by id", () => {
  describe.each(Object.entries(BY_ID))("%s", (_name, act) => {
    it("changes nothing, and answers as a nonexistent id does", async () => {
      const before = await everything(A);
      const mine = await everything(B);

      expect(await act(aWorkout)).toEqual(WORKOUT_NOT_FOUND);
      expect(await act(`no-such-id-${RUN}`)).toEqual(WORKOUT_NOT_FOUND);

      expect(await everything(A)).toEqual(before);
      expect(await everything(B)).toEqual(mine);
    });
  });

  it("is still the owner's to change", async () => {
    actAs(A);
    expect(await updateWorkout(aWorkout, { name: "Alpha Day 2", exerciseIds: [aExercise] })).toEqual(
      { ok: true },
    );
    expect(await deleteWorkout(aWorkout)).toEqual({ ok: true });
    expect(await everything(A)).toEqual([]);
    expect(await everything(B)).toHaveLength(1);
  });

  it("is not reached by another account's Exercise archive", async () => {
    // B archives their own Exercise; A's Workout, which can't list it, is unaffected.
    expect(await archiveExercise(bExercise)).toEqual({ ok: true });
    expect(await archiveExercise(aExercise)).toEqual(EXERCISE_NOT_FOUND);
    expect((await everything(A))[0].exercises).toHaveLength(1);
    expect((await everything(B))[0].exercises).toHaveLength(0);
  });
});

describe("another account's Exercise, or a bad id, inside a Workout's list", () => {
  it("can't be placed in a new Workout", async () => {
    const before = await everything(B);
    expect(await createWorkout({ name: "Stolen", exerciseIds: [bExercise, aExercise] })).toEqual(
      EXERCISE_NOT_FOUND,
    );
    expect(await createWorkout({ name: "Missing", exerciseIds: [`no-such-id-${RUN}`] })).toEqual(
      EXERCISE_NOT_FOUND,
    );
    expect(await everything(B)).toEqual(before);
    expect(await prisma.fitnessWorkoutExercise.count({ where: { exerciseId: aExercise } })).toBe(1);
  });

  it("can't be placed in one of the caller's own Workouts", async () => {
    const before = await everything(B);
    expect(
      await updateWorkout(bWorkout, { name: "Bravo Day", exerciseIds: [bExercise, aExercise] }),
    ).toEqual(EXERCISE_NOT_FOUND);
    expect(await everything(B)).toEqual(before);
  });

  it("can't be placed in another account's Workout, which answers as nonexistent", async () => {
    const before = await everything(A);
    expect(await updateWorkout(aWorkout, { name: "Hijacked", exerciseIds: [bExercise] })).toEqual(
      WORKOUT_NOT_FOUND,
    );
    expect(await everything(A)).toEqual(before);
  });

  it.each([undefined, null, "", {}, { not: "" }, [undefined], [{}], [{ not: "" }], [""]])(
    "%j never reaches a query",
    async (crafted) => {
      const before = await everything(B);
      expect(
        await createWorkout({ name: "Crafted", exerciseIds: crafted as unknown as string[] }),
      ).toEqual(EXERCISE_NOT_FOUND);
      expect(
        await updateWorkout(bWorkout, {
          name: "Crafted",
          exerciseIds: crafted as unknown as string[],
        }),
      ).toEqual(EXERCISE_NOT_FOUND);
      expect(await everything(B)).toEqual(before);
    },
  );
});

describe("another account's id inside the input", () => {
  it("ignores a userId and an id, so a Workout can't be planted on or over another account's", async () => {
    const before = await everything(A);
    const smuggled = { name: "Planted", exerciseIds: [], userId: A, id: aWorkout };
    await createWorkout(smuggled as never);
    await updateWorkout(bWorkout, { ...smuggled, name: "Planted too" } as never);

    expect(await everything(A)).toEqual(before);
    expect(await prisma.fitnessWorkout.count({ where: { userId: B, name: "Planted" } })).toBe(1);
    expect(await prisma.fitnessWorkout.count({ where: { userId: B, name: "Planted too" } })).toBe(
      1,
    );
  });
});

// A page is an async function returning elements; everything it hands to the browser is in
// their props, so the serialised tree is what the account gets to see.
describe("what an account's pages show", () => {
  it("lists only its own Workouts, and only its own Exercises to pick from", async () => {
    const html = JSON.stringify(await FitnessWorkoutsPage());
    expect(html).toContain("Bravo Day");
    expect(html).toContain("Bravo Press");
    expect(html).toContain(bWorkout);
    expect(html).toContain(bExercise);
    expect(html).not.toContain("Alpha");
    expect(html).not.toContain("alpha");
    expect(html).not.toContain(aWorkout);
    expect(html).not.toContain(aExercise);
  });

  it("offers no archived Exercise to pick from", async () => {
    await prisma.fitnessExercise.create({
      data: { userId: B, name: "Bravo Retired", archivedAt: new Date() },
    });
    const html = JSON.stringify(await FitnessWorkoutsPage());
    expect(html).not.toContain("Bravo Retired");
  });
});

describe("the Workout read itself", () => {
  it("listWorkouts returns only the caller's own Workouts, with only their own Exercises", async () => {
    const lists = await listWorkouts(B);
    expect(lists.map((w) => w.id)).toEqual([bWorkout]);
    expect(lists[0].exercises.map((e) => e.id)).toEqual([bExercise]);
    expect(JSON.stringify(lists)).not.toContain("Alpha");
  });
});
