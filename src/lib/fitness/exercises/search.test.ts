import { describe, expect, it } from "vitest";

import { filterExercises } from "./search";

const bench = { name: "Bench Press", note: "Chest" };
const row = { name: "Cable Row", note: null };
const squat = { name: "Back Squat", note: "legs, quads" };
const all = [bench, row, squat];

describe("filterExercises", () => {
  it("returns everything for a blank search", () => {
    expect(filterExercises(all, "")).toEqual(all);
    expect(filterExercises(all, "   ")).toEqual(all);
  });

  it("matches the name without regard to case, anywhere in it", () => {
    expect(filterExercises(all, "PRESS")).toEqual([bench]);
    expect(filterExercises(all, "ack")).toEqual([squat]);
  });

  it("matches the muscle group or note too", () => {
    expect(filterExercises(all, "quads")).toEqual([squat]);
    expect(filterExercises(all, "chest")).toEqual([bench]);
  });

  it("keeps the order it was given and returns nothing when nothing matches", () => {
    expect(filterExercises(all, "e")).toEqual(all);
    expect(filterExercises(all, "zzz")).toEqual([]);
  });
});
