import { describe, expect, it } from "vitest";

import { daysOfWeek, isInWeek, weekContaining, weekdayName, weekOf } from "./week";
import { asLocalDate } from "./plainDay";

const TUESDAY_10AM_CHICAGO = new Date("2026-12-29T16:00:00Z");
const SUNDAY_EVENING_CHICAGO_MONDAY_NOON_TOKYO = new Date("2026-12-28T03:00:00Z");
const WEDNESDAY_AFTER_CLOCKS_WENT_BACK = new Date("2026-11-04T18:00:00Z");
const MONDAY_AFTER_CLOCKS_WENT_FORWARD = new Date("2026-03-09T12:00:00Z");

describe("weekContaining", () => {
  it("is the Monday to Sunday week around a plain day", () => {
    expect(weekContaining(asLocalDate("2026-12-29"))).toEqual({ start: "2026-12-28", end: "2027-01-03" });
  });

  it("starts on the day itself for a Monday and ends on it for a Sunday", () => {
    expect(weekContaining(asLocalDate("2026-12-28"))).toEqual({ start: "2026-12-28", end: "2027-01-03" });
    expect(weekContaining(asLocalDate("2027-01-03"))).toEqual({ start: "2026-12-28", end: "2027-01-03" });
  });

  it("crosses month and year ends", () => {
    expect(weekContaining(asLocalDate("2027-01-01"))).toEqual({ start: "2026-12-28", end: "2027-01-03" });
    expect(weekContaining(asLocalDate("2026-10-31"))).toEqual({ start: "2026-10-26", end: "2026-11-01" });
  });
});

describe("daysOfWeek", () => {
  it("lists the seven days Monday first", () => {
    expect(daysOfWeek({ start: asLocalDate("2026-12-28"), end: asLocalDate("2027-01-03") })).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });
});

describe("isInWeek", () => {
  const week = { start: asLocalDate("2026-12-28"), end: asLocalDate("2027-01-03") };

  it("includes both ends and excludes the days around", () => {
    expect(isInWeek(asLocalDate("2026-12-28"), week)).toBe(true);
    expect(isInWeek(asLocalDate("2027-01-03"), week)).toBe(true);
    expect(isInWeek(asLocalDate("2026-12-27"), week)).toBe(false);
    expect(isInWeek(asLocalDate("2027-01-04"), week)).toBe(false);
  });
});

describe("weekOf", () => {
  it("is the Monday to Sunday week of the Account's local today", () => {
    expect(weekOf(TUESDAY_10AM_CHICAGO, "America/Chicago")).toEqual({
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
});

describe("weekdayName", () => {
  it("names the day of a plain date, whatever the server's own zone", () => {
    expect(weekdayName(asLocalDate("2026-12-31"))).toBe("Thursday");
    expect(weekdayName(asLocalDate("2026-12-28"))).toBe("Monday");
    expect(weekdayName(asLocalDate("2027-01-03"))).toBe("Sunday");
  });
});
