import { describe, expect, it } from "vitest";

import { EXERCISE_NAME_MAX, EXERCISE_NOTE_MAX, parseExerciseInput } from "./validation";

describe("parseExerciseInput", () => {
  it("trims the name and defaults the unit to kg", () => {
    expect(parseExerciseInput({ name: "  Chest Press  " })).toEqual({
      ok: true,
      value: { name: "Chest Press", note: null, unit: "KG" },
    });
  });

  it("keeps a chosen unit of lb", () => {
    const result = parseExerciseInput({ name: "Leg Press", unit: "LB" });
    expect(result).toMatchObject({ ok: true, value: { unit: "LB" } });
  });

  it("turns a blank note into none and trims a real one", () => {
    expect(parseExerciseInput({ name: "Row", note: "   " })).toMatchObject({
      value: { note: null },
    });
    expect(parseExerciseInput({ name: "Row", note: "  Back  " })).toMatchObject({
      value: { note: "Back" },
    });
  });

  it.each(["", "   "])("refuses the blank name %j", (name) => {
    expect(parseExerciseInput({ name })).toEqual({ ok: false, error: "Enter an exercise name." });
  });

  it("accepts a name at the limit and refuses one past it", () => {
    expect(parseExerciseInput({ name: "a".repeat(EXERCISE_NAME_MAX) }).ok).toBe(true);
    expect(parseExerciseInput({ name: "a".repeat(EXERCISE_NAME_MAX + 1) })).toEqual({
      ok: false,
      error: `Keep the name to ${EXERCISE_NAME_MAX} characters or fewer.`,
    });
  });

  it("accepts a note at the limit and refuses one past it", () => {
    expect(parseExerciseInput({ name: "Row", note: "a".repeat(EXERCISE_NOTE_MAX) }).ok).toBe(true);
    expect(parseExerciseInput({ name: "Row", note: "a".repeat(EXERCISE_NOTE_MAX + 1) })).toEqual({
      ok: false,
      error: `Keep the note to ${EXERCISE_NOTE_MAX} characters or fewer.`,
    });
  });

  it.each(["kg", "stone", "", null, 3, {}])("refuses the unit %j", (unit) => {
    expect(parseExerciseInput({ name: "Row", unit: unit as never })).toEqual({
      ok: false,
      error: "Choose kg or lb.",
    });
  });

  it.each([undefined, null, 5, {}])("refuses a name that isn't text: %j", (name) => {
    expect(parseExerciseInput({ name: name as never })).toEqual({
      ok: false,
      error: "Enter an exercise name.",
    });
  });

  it.each([undefined, null, "Row", 5])("refuses input that isn't an object: %j", (input) => {
    expect(parseExerciseInput(input as never)).toEqual({
      ok: false,
      error: "Enter an exercise name.",
    });
  });

  it("treats a note that isn't text as an error rather than throwing", () => {
    expect(parseExerciseInput({ name: "Row", note: 5 as never }).ok).toBe(false);
  });
});
