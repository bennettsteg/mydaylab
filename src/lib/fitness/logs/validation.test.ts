import { describe, expect, it } from "vitest";

import { asLocalDate } from "@/lib/time";

import {
  MAX_REPS,
  MAX_SET_POSITION,
  MAX_WEIGHT,
  parseLogDate,
  parseSetInput,
} from "./validation";

describe("parseSetInput", () => {
  const input = (overrides: Record<string, unknown> = {}) => ({
    weight: "52.5",
    reps: "8",
    position: 0,
    ...overrides,
  });

  it("accepts a decimal weight and whole-number reps, as text or numbers", () => {
    expect(parseSetInput(input())).toEqual({
      ok: true,
      value: { weight: 52.5, reps: 8, position: 0 },
    });
    expect(parseSetInput(input({ weight: 100, reps: 5, position: 3 }))).toEqual({
      ok: true,
      value: { weight: 100, reps: 5, position: 3 },
    });
  });

  it("trims text and takes a comma as the decimal separator", () => {
    expect(parseSetInput(input({ weight: " 52,5 ", reps: " 8 " }))).toEqual({
      ok: true,
      value: { weight: 52.5, reps: 8, position: 0 },
    });
  });

  it("accepts the largest weight and reps, and two decimal places", () => {
    expect(parseSetInput(input({ weight: MAX_WEIGHT, reps: MAX_REPS }))).toMatchObject({
      ok: true,
    });
    expect(parseSetInput(input({ weight: "52.25" }))).toMatchObject({
      ok: true,
      value: { weight: 52.25 },
    });
  });

  const NOT_A_NUMBER = "Enter the weight as a number, like 52.5.";
  it.each([
    ["an empty weight", { weight: "" }, "Enter a weight."],
    ["a blank weight", { weight: "   " }, "Enter a weight."],
    ["a missing weight", { weight: undefined }, "Enter a weight."],
    ["a weight that isn't a number", { weight: "heavy" }, NOT_A_NUMBER],
    ["a weight with trailing text", { weight: "52kg" }, NOT_A_NUMBER],
    ["an exponent weight", { weight: "1e2" }, NOT_A_NUMBER],
    ["Infinity", { weight: Infinity }, NOT_A_NUMBER],
    ["NaN", { weight: NaN }, NOT_A_NUMBER],
    ["a weight that is an object", { weight: { not: "" } }, NOT_A_NUMBER],
    ["a negative weight", { weight: "-5" }, "The weight must be more than 0."],
    ["a zero weight", { weight: "0" }, "The weight must be more than 0."],
    [
      "too heavy a weight",
      { weight: MAX_WEIGHT + 1 },
      `The weight can't be more than ${MAX_WEIGHT}.`,
    ],
    ["three decimal places", { weight: "52.125" }, "Use at most 2 decimal places for the weight."],
  ])("rejects %s", (_name, overrides, error) => {
    expect(parseSetInput(input(overrides))).toEqual({ ok: false, error });
  });

  it.each([
    ["empty reps", { reps: "" }, "Enter the number of reps."],
    ["missing reps", { reps: undefined }, "Enter the number of reps."],
    ["decimal reps", { reps: "8.5" }, "Reps must be a whole number."],
    ["decimal reps as a number", { reps: 8.5 }, "Reps must be a whole number."],
    ["reps that aren't a number", { reps: "eight" }, "Reps must be a whole number."],
    ["zero reps", { reps: "0" }, "Reps must be at least 1."],
    ["negative reps", { reps: -3 }, "Reps must be at least 1."],
    ["too many reps", { reps: MAX_REPS + 1 }, `Reps can't be more than ${MAX_REPS}.`],
  ])("rejects %s", (_name, overrides, error) => {
    expect(parseSetInput(input(overrides))).toEqual({ ok: false, error });
  });

  it.each([
    ["a negative position", -1],
    ["a decimal position", 1.5],
    ["a position past the limit", MAX_SET_POSITION + 1],
    ["a text position", "1"],
    ["a missing position", undefined],
  ])("rejects %s", (_name, position) => {
    expect(parseSetInput(input({ position }))).toEqual({
      ok: false,
      error: "That set row is out of range.",
    });
  });

  it("rejects input that isn't an object", () => {
    expect(parseSetInput(null as never)).toMatchObject({ ok: false });
    expect(parseSetInput(undefined as never)).toMatchObject({ ok: false });
  });
});

describe("parseLogDate", () => {
  const today = asLocalDate("2026-12-29");

  it("defaults to today when no date is given", () => {
    expect(parseLogDate(undefined, today)).toEqual({ ok: true, value: today });
    expect(parseLogDate(null, today)).toEqual({ ok: true, value: today });
    expect(parseLogDate("", today)).toEqual({ ok: true, value: today });
  });

  it("accepts today and a past day", () => {
    expect(parseLogDate("2026-12-29", today)).toEqual({ ok: true, value: "2026-12-29" });
    expect(parseLogDate("2026-01-05", today)).toEqual({ ok: true, value: "2026-01-05" });
    expect(parseLogDate("2024-02-29", today)).toEqual({ ok: true, value: "2024-02-29" });
  });

  it.each([
    ["a future day", "2026-12-30", "Choose today or an earlier day."],
    ["a malformed date", "29/12/2026", "Choose a valid date."],
    ["a date that doesn't exist", "2026-02-30", "Choose a valid date."],
    ["a non-leap Feb 29", "2025-02-29", "Choose a valid date."],
    ["a month out of range", "2026-13-01", "Choose a valid date."],
    ["a date that isn't text", 20261229, "Choose a valid date."],
    ["an object", {}, "Choose a valid date."],
    ["a date before 2000", "1999-12-31", "Choose a date from the year 2000 on."],
  ])("rejects %s", (_name, date, error) => {
    expect(parseLogDate(date, today)).toEqual({ ok: false, error });
  });
});
