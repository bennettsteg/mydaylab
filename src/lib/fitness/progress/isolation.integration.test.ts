import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import FitnessProgressPage from "@/app/fitness/progress/page";
import { prisma } from "@/lib/db";
import { NON_ID_VALUES, serialisedPage } from "@/lib/fitness/testing";

import { getProgression } from "./store";

const acting = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/session", () => ({ requireUserId: async () => acting.userId }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const RUN = `${process.pid}-${Date.now()}`;
const A = `fitness-progress-isolation-a-${RUN}`;
const B = `fitness-progress-isolation-b-${RUN}`;

let aExercise: string;
let bExercise: string;

async function build(userId: string, name: string, weight: number) {
  const exercise = await prisma.fitnessExercise.create({ data: { userId, name } });
  await prisma.fitnessWorkoutLog.create({
    data: {
      userId,
      localDate: new Date("2026-12-20T00:00:00Z"),
      exercises: { create: { exerciseId: exercise.id, position: 0 } },
      sets: { create: { exerciseId: exercise.id, position: 0, weight, reps: 5 } },
    },
  });
  return exercise.id;
}

const page = (exercise?: unknown) =>
  FitnessProgressPage({
    searchParams: Promise.resolve(exercise === undefined ? {} : { exercise: exercise as string }),
  });

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.user.createMany({ data: [{ id: A }, { id: B }] });
  aExercise = await build(A, "Alpha Press", 123);
  bExercise = await build(B, "Bravo Press", 77);
  acting.userId = B;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.$disconnect();
});

describe("Fitness Progress isolation", () => {
  it("reads only the account's own Progression", async () => {
    expect((await getProgression(B, bExercise))!.summary!.best).toBe(77);
    expect(await getProgression(B, aExercise)).toBeNull();
    expect(await getProgression(A, bExercise)).toBeNull();
    expect((await getProgression(A, aExercise))!.summary!.best).toBe(123);
  });

  it("answers another account's Exercise exactly as a nonexistent one", async () => {
    expect(await getProgression(B, aExercise)).toEqual(await getProgression(B, "no-such-exercise"));
  });

  it("cannot be steered with ids that read as filters", async () => {
    for (const crafted of NON_ID_VALUES) {
      expect(await getProgression(B, crafted)).toBeNull();
    }
  });

  it("shows only the account's own Exercises and numbers on the page", async () => {
    for (const shown of [await serialisedPage(page()), await serialisedPage(page(bExercise))]) {
      expect(shown).toContain("Bravo Press");
      expect(shown).not.toContain("Alpha");
      expect(shown).not.toContain("123");
    }
  });

  it("is a 404 for another account's Exercise, an unknown one and a crafted one", async () => {
    for (const bad of [aExercise, "no-such-exercise", "", ["x"], { not: "" }]) {
      await expect(page(bad)).rejects.toThrow("NEXT_NOT_FOUND");
    }
  });
});
