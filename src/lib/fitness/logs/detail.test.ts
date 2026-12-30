import { describe, expect, it } from "vitest";

import { asLocalDate } from "@/lib/time";

import { exerciseNamesAndSetCount, toLogDetail } from "./detail";

const entry = (exerciseId: string, name: string, archivedAt: Date | null = null) => ({
  exerciseId,
  exercise: { name, unit: "KG" as const, archivedAt },
});
const set = (id: string, exerciseId: string, weight: number, reps: number) => ({
  id,
  exerciseId,
  weight: { toNumber: () => weight },
  reps,
});

describe("toLogDetail", () => {
  it("lists each exercise with its own sets, in the order given, as plain numbers", () => {
    const detail = toLogDetail({
      id: "log-1",
      localDate: new Date("2026-12-10T00:00:00Z"),
      workoutName: "Push",
      exercises: [entry("press", "Press"), entry("fly", "Fly", new Date("2026-12-01T00:00:00Z"))],
      sets: [set("s1", "press", 50, 10), set("s2", "fly", 20, 12), set("s3", "press", 55, 8)],
    });

    expect(detail).toEqual({
      id: "log-1",
      date: asLocalDate("2026-12-10"),
      workoutName: "Push",
      exercises: [
        {
          exerciseId: "press",
          name: "Press",
          unit: "KG",
          archived: false,
          sets: [
            { id: "s1", weight: 50, reps: 10 },
            { id: "s3", weight: 55, reps: 8 },
          ],
        },
        {
          exerciseId: "fly",
          name: "Fly",
          unit: "KG",
          archived: true,
          sets: [{ id: "s2", weight: 20, reps: 12 }],
        },
      ],
    });
  });
});

describe("exerciseNamesAndSetCount", () => {
  it("names only the exercises that have sets, and counts every set", () => {
    expect(
      exerciseNamesAndSetCount({
        exercises: [entry("press", "Press"), entry("fly", "Fly")],
        sets: [{ exerciseId: "press" }, { exerciseId: "press" }],
      }),
    ).toEqual({ exerciseNames: ["Press"], setCount: 2 });
  });

  it("names every listed exercise while the log has no sets yet", () => {
    expect(
      exerciseNamesAndSetCount({
        exercises: [entry("press", "Press"), entry("fly", "Fly")],
        sets: [],
      }),
    ).toEqual({ exerciseNames: ["Press", "Fly"], setCount: 0 });
  });
});
