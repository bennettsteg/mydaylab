import { describe, expect, it } from "vitest";

import { daysAgoLabel, daysSince, isInWeekOf, weekOf } from "./dates";

const TUESDAY_10AM_CHICAGO = new Date("2026-12-29T16:00:00Z");
const SUNDAY_EVENING_CHICAGO_MONDAY_NOON_TOKYO = new Date("2026-12-28T03:00:00Z");
const WEDNESDAY_AFTER_CLOCKS_WENT_BACK = new Date("2026-11-04T18:00:00Z");
const MONDAY_AFTER_CLOCKS_WENT_FORWARD = new Date("2026-03-09T12:00:00Z");

describe("daysSince", () => {
  it("is 0 for the same day, 1 for yesterday and 3 for three days earlier", () => {
    expect(daysSince("2026-12-29", "2026-12-29")).toBe(0);
    expect(daysSince("2026-12-28", "2026-12-29")).toBe(1);
    expect(daysSince("2026-12-26", "2026-12-29")).toBe(3);
  });

  it("counts across month and year ends and leap days", () => {
    expect(daysSince("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysSince("2028-02-28", "2028-03-01")).toBe(2);
    expect(daysSince("2026-01-01", "2026-12-29")).toBe(362);
  });

  it("is unaffected by daylight saving, which only ever moves instants, not stored days", () => {
    const beforeSpringForward = "2026-03-07";
    const afterSpringForward = "2026-03-09";
    const beforeAutumnBack = "2026-10-31";
    const afterAutumnBack = "2026-11-02";
    expect(daysSince(beforeSpringForward, afterSpringForward)).toBe(2);
    expect(daysSince(beforeAutumnBack, afterAutumnBack)).toBe(2);
  });

  it("is negative for a day after today, as after moving to an earlier timezone", () => {
    expect(daysSince("2026-12-30", "2026-12-29")).toBe(-1);
  });
});

describe("daysAgoLabel", () => {
  it("reads Today, Yesterday, then N days ago", () => {
    expect(daysAgoLabel(0)).toBe("Today");
    expect(daysAgoLabel(1)).toBe("Yesterday");
    expect(daysAgoLabel(3)).toBe("3 days ago");
    expect(daysAgoLabel(30)).toBe("30 days ago");
  });

  it("calls a day that is ahead of today Today rather than inventing a future", () => {
    expect(daysAgoLabel(-1)).toBe("Today");
  });
});

describe("weekOf", () => {
  it("is the Monday to Sunday week of the Account's local today", () => {
    expect(weekOf(TUESDAY_10AM_CHICAGO, "America/Chicago")).toEqual({
      start: "2026-12-28",
      end: "2027-01-03",
    });
  });

  it("starts on the day itself when today is Monday, and ends today when it is Sunday", () => {
    expect(weekOf(new Date("2026-12-28T18:00:00Z"), "UTC")).toEqual({
      start: "2026-12-28",
      end: "2027-01-03",
    });
    expect(weekOf(new Date("2027-01-03T18:00:00Z"), "UTC")).toEqual({
      start: "2026-12-28",
      end: "2027-01-03",
    });
  });

  it("uses the local day, not the UTC one", () => {
    expect(weekOf(SUNDAY_EVENING_CHICAGO_MONDAY_NOON_TOKYO, "America/Chicago")).toEqual({
      start: "2026-12-21",
      end: "2026-12-27",
    });
    expect(weekOf(SUNDAY_EVENING_CHICAGO_MONDAY_NOON_TOKYO, "Asia/Tokyo")).toEqual({
      start: "2026-12-28",
      end: "2027-01-03",
    });
  });

  it("holds across a daylight saving change inside the week", () => {
    expect(weekOf(WEDNESDAY_AFTER_CLOCKS_WENT_BACK, "America/Chicago")).toEqual({
      start: "2026-11-02",
      end: "2026-11-08",
    });
    expect(weekOf(MONDAY_AFTER_CLOCKS_WENT_FORWARD, "America/Chicago")).toEqual({
      start: "2026-03-09",
      end: "2026-03-15",
    });
  });

  it("crosses a month and year end", () => {
    expect(weekOf(new Date("2027-01-01T12:00:00Z"), "UTC")).toEqual({
      start: "2026-12-28",
      end: "2027-01-03",
    });
  });
});

describe("isInWeekOf", () => {
  const week = { start: "2026-12-28", end: "2027-01-03" };

  it("includes both ends and excludes the days around", () => {
    expect(isInWeekOf("2026-12-28", week)).toBe(true);
    expect(isInWeekOf("2027-01-03", week)).toBe(true);
    expect(isInWeekOf("2026-12-27", week)).toBe(false);
    expect(isInWeekOf("2027-01-04", week)).toBe(false);
  });
});
