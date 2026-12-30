import { describe, expect, it } from "vitest";

import {
  asTimeOfDay,
  compareTimesOfDay,
  hasReachedTimeOfDay,
  minutesSinceMidnight,
  parseTimeOfDay,
} from "./timeOfDay";

describe("parseTimeOfDay", () => {
  it.each(["00:00", "09:05", "12:00", "23:59"])("accepts %s", (value) => {
    expect(parseTimeOfDay(value)).toBe(value);
  });

  it.each([
    "24:00",
    "9:05",
    "09:5",
    "09:60",
    "0905",
    "09:05:00",
    " 09:05",
    "",
    undefined,
    null,
    905,
    {},
  ])("refuses %j", (value) => {
    expect(parseTimeOfDay(value)).toBeNull();
  });
});

describe("minutesSinceMidnight", () => {
  it("counts the minutes from 00:00", () => {
    expect(minutesSinceMidnight(asTimeOfDay("00:00"))).toBe(0);
    expect(minutesSinceMidnight(asTimeOfDay("09:30"))).toBe(570);
    expect(minutesSinceMidnight(asTimeOfDay("23:59"))).toBe(1439);
  });
});

describe("compareTimesOfDay", () => {
  it("orders by the clock, not by the text of a time with a different width", () => {
    expect(compareTimesOfDay(asTimeOfDay("09:00"), asTimeOfDay("10:00"))).toBeLessThan(0);
    expect(compareTimesOfDay(asTimeOfDay("10:00"), asTimeOfDay("09:00"))).toBeGreaterThan(0);
    expect(compareTimesOfDay(asTimeOfDay("09:00"), asTimeOfDay("09:00"))).toBe(0);
  });
});

describe("hasReachedTimeOfDay", () => {
  it("is true from the target time onward", () => {
    const target = asTimeOfDay("08:00");
    expect(hasReachedTimeOfDay(asTimeOfDay("07:59"), target)).toBe(false);
    expect(hasReachedTimeOfDay(asTimeOfDay("08:00"), target)).toBe(true);
    expect(hasReachedTimeOfDay(asTimeOfDay("23:59"), target)).toBe(true);
  });
});
