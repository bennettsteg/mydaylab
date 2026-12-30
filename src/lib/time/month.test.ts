import { describe, expect, it } from "vitest";

import { monthBounds, monthGrid, monthOfDay, monthTitle, shiftMonth } from "./month";
import { asLocalDate } from "./plainDay";

describe("monthGrid", () => {
  it("lays October 2026 out as five Sunday-first weeks, padded with blanks", () => {
    const weeks = monthGrid({ year: 2026, month: 10 });
    expect(weeks).toHaveLength(5);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0].map((cell) => cell?.day ?? null)).toEqual([null, null, null, null, 1, 2, 3]);
    expect(weeks[0][4]?.date).toBe("2026-10-01");
    expect(weeks[4].map((cell) => cell?.day ?? null)).toEqual([25, 26, 27, 28, 29, 30, 31]);
  });

  it("lays December 2026 out ending mid-week", () => {
    const weeks = monthGrid({ year: 2026, month: 12 });
    expect(weeks[0].map((cell) => cell?.day ?? null)).toEqual([null, null, 1, 2, 3, 4, 5]);
    expect(weeks[0][2]?.date).toBe("2026-12-01");
    expect(weeks[4].map((cell) => cell?.day ?? null)).toEqual([27, 28, 29, 30, 31, null, null]);
  });

  it("needs only four weeks when February starts on a Sunday", () => {
    expect(monthGrid({ year: 2026, month: 2 })).toHaveLength(4);
  });

  it("needs six weeks when a 31-day month starts on a Saturday", () => {
    const weeks = monthGrid({ year: 2026, month: 8 });
    expect(weeks).toHaveLength(6);
    expect(weeks[5].map((cell) => cell?.day ?? null)).toEqual([30, 31, null, null, null, null, null]);
  });

  it("has a 29th of February in a leap year only", () => {
    const februaryDates = (year: number) =>
      monthGrid({ year, month: 2 })
        .flat()
        .flatMap((cell) => (cell ? [cell.date] : []));
    expect(februaryDates(2028)).toHaveLength(29);
    expect(februaryDates(2028).at(-1)).toBe("2028-02-29");
    expect(februaryDates(2027)).toHaveLength(28);
    expect(februaryDates(2100)).toHaveLength(28);
  });
});

describe("shiftMonth", () => {
  it("rolls over year boundaries in both directions", () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth({ year: 2026, month: 10 }, 0)).toEqual({ year: 2026, month: 10 });
    expect(shiftMonth({ year: 2026, month: 3 }, -15)).toEqual({ year: 2024, month: 12 });
    expect(shiftMonth({ year: 2026, month: 3 }, 22)).toEqual({ year: 2028, month: 1 });
  });
});

describe("monthOfDay", () => {
  it("reads the month a plain day belongs to, with no timezone in it", () => {
    expect(monthOfDay(asLocalDate("2026-12-31"))).toEqual({ year: 2026, month: 12 });
    expect(monthOfDay(asLocalDate("2027-01-01"))).toEqual({ year: 2027, month: 1 });
  });
});

describe("monthBounds", () => {
  it("is the first day of the month up to the first day of the next", () => {
    expect(monthBounds({ year: 2026, month: 2 })).toEqual({ from: "2026-02-01", before: "2026-03-01" });
    expect(monthBounds({ year: 2026, month: 12 })).toEqual({ from: "2026-12-01", before: "2027-01-01" });
  });
});

describe("monthTitle", () => {
  it("names the month and year", () => {
    expect(monthTitle({ year: 2026, month: 12 })).toBe("December 2026");
  });
});
