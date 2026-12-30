import { describe, expect, it } from "vitest";

import type { ExerciseRow } from "@/lib/fitness/exercises/store";

import { defaultProgressExerciseId } from "./defaultExercise";

const exercise = (id: string, hasSets: boolean): ExerciseRow => ({
  id,
  name: id,
  note: null,
  unit: "KG",
  hasSets,
});

describe("defaultProgressExerciseId", () => {
  it("is the first active Exercise with Sets", () => {
    expect(
      defaultProgressExerciseId({
        active: [exercise("bench", false), exercise("squat", true), exercise("row", true)],
        archived: [exercise("curl", true)],
      }),
    ).toBe("squat");
  });

  it("falls back to an archived Exercise with Sets when no active one has any", () => {
    expect(
      defaultProgressExerciseId({
        active: [exercise("bench", false)],
        archived: [exercise("old", false), exercise("curl", true)],
      }),
    ).toBe("curl");
  });

  it("is the first Exercise when none has Sets", () => {
    expect(
      defaultProgressExerciseId({
        active: [exercise("bench", false)],
        archived: [exercise("curl", false)],
      }),
    ).toBe("bench");
    expect(
      defaultProgressExerciseId({ active: [], archived: [exercise("curl", false)] }),
    ).toBe("curl");
  });

  it("is none when the account has no Exercises", () => {
    expect(defaultProgressExerciseId({ active: [], archived: [] })).toBeUndefined();
  });
});
