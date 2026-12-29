import { describe, expect, it } from "vitest";

import {
  parseWorkoutInput,
  WORKOUT_EXERCISES_MAX,
  WORKOUT_EXERCISE_MISSING_MESSAGE,
  WORKOUT_NAME_MAX,
} from "./validation";

describe("parseWorkoutInput", () => {
  it("trims the name and keeps the Exercises in the order given", () => {
    expect(parseWorkoutInput({ name: "  Push day  ", exerciseIds: ["b", "a", "c"] })).toEqual({
      ok: true,
      value: { name: "Push day", exerciseIds: ["b", "a", "c"] },
    });
  });

  it("allows a Workout with no Exercises yet", () => {
    expect(parseWorkoutInput({ name: "Empty", exerciseIds: [] })).toEqual({
      ok: true,
      value: { name: "Empty", exerciseIds: [] },
    });
  });

  it.each(["", "   "])("refuses the blank name %j", (name) => {
    expect(parseWorkoutInput({ name, exerciseIds: [] })).toEqual({
      ok: false,
      error: "Enter a workout name.",
    });
  });

  it("accepts a name at the limit and refuses one past it", () => {
    expect(parseWorkoutInput({ name: "a".repeat(WORKOUT_NAME_MAX), exerciseIds: [] }).ok).toBe(
      true,
    );
    expect(parseWorkoutInput({ name: "a".repeat(WORKOUT_NAME_MAX + 1), exerciseIds: [] })).toEqual({
      ok: false,
      error: `Keep the name to ${WORKOUT_NAME_MAX} characters or fewer.`,
    });
  });

  it("refuses an Exercise listed twice", () => {
    expect(parseWorkoutInput({ name: "Push", exerciseIds: ["a", "b", "a"] })).toEqual({
      ok: false,
      error: "An exercise can only be in a workout once.",
    });
  });

  it("accepts as many Exercises as the limit and refuses one more", () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `id${i}`);
    expect(parseWorkoutInput({ name: "Big", exerciseIds: ids(WORKOUT_EXERCISES_MAX) }).ok).toBe(
      true,
    );
    expect(
      parseWorkoutInput({ name: "Big", exerciseIds: ids(WORKOUT_EXERCISES_MAX + 1) }),
    ).toEqual({
      ok: false,
      error: `A workout can hold up to ${WORKOUT_EXERCISES_MAX} exercises.`,
    });
  });

  // Input comes from the client, so anything may arrive whatever the types say.
  it.each([undefined, null, "a", 5, {}, { not: "" }])(
    "answers an Exercise list of %j as it does a missing Exercise",
    (exerciseIds) => {
      expect(parseWorkoutInput({ name: "Push", exerciseIds } as never)).toEqual({
        ok: false,
        error: WORKOUT_EXERCISE_MISSING_MESSAGE,
      });
    },
  );

  it.each([undefined, null, "", {}, { not: "" }, 5])(
    "answers the Exercise id %j as it does a missing Exercise",
    (bad) => {
      expect(parseWorkoutInput({ name: "Push", exerciseIds: ["a", bad] } as never)).toEqual({
        ok: false,
        error: WORKOUT_EXERCISE_MISSING_MESSAGE,
      });
    },
  );

  it.each([undefined, null, 5, {}])("refuses the input %j", (input) => {
    expect(parseWorkoutInput(input as never)).toEqual({
      ok: false,
      error: "Enter a workout name.",
    });
  });
});
