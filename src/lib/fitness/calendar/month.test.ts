import { describe, expect, it } from "vitest";

import {
  groupLogsByDay,
  monthBounds,
  monthGrid,
  monthOfDay,
  monthParam,
  monthTitle,
  parseDayParam,
  parseMonthParam,
  parseYearMonth,
  shiftMonth,
} from "./month";

describe("monthGrid", () => {
  it("lays December 2026 out as five Sunday-first weeks, padded with blanks", () => {
    const weeks = monthGrid({ year: 2026, month: 12 });
    expect(weeks).toHaveLength(5);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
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
  it("reads the month a stored day belongs to, with no timezone in it", () => {
    expect(monthOfDay("2026-12-31")).toEqual({ year: 2026, month: 12 });
    expect(monthOfDay("2027-01-01")).toEqual({ year: 2027, month: 1 });
  });
});

describe("monthBounds", () => {
  it("is the first day of the month up to the first day of the next", () => {
    expect(monthBounds({ year: 2026, month: 2 })).toEqual({ from: "2026-02-01", before: "2026-03-01" });
    expect(monthBounds({ year: 2026, month: 12 })).toEqual({ from: "2026-12-01", before: "2027-01-01" });
  });
});

describe("parsing what a link carries", () => {
  it("reads a month as YYYY-MM and round-trips it", () => {
    expect(parseMonthParam("2026-12")).toEqual({ year: 2026, month: 12 });
    expect(monthParam({ year: 2026, month: 3 })).toBe("2026-03");
  });

  it.each([undefined, "", "2026", "2026-13", "2026-00", "2026-1", "abc", "2026-12-01", "1999-12", ["2026-12"]])(
    "reads %j as no month",
    (value) => {
      expect(parseMonthParam(value as never)).toBeNull();
    },
  );

  it("reads a month handed over as a year and month", () => {
    expect(parseYearMonth({ year: 2026, month: 12 })).toEqual({ year: 2026, month: 12 });
    expect(parseYearMonth({ year: 2000, month: 1 })).toEqual({ year: 2000, month: 1 });
  });

  it.each([
    undefined,
    null,
    {},
    { not: "" },
    [],
    "2026-12",
    { year: 2026, month: 13 },
    { year: 2026, month: 0 },
    { year: 1999, month: 12 },
    { year: 10000, month: 1 },
    { year: 2026.5, month: 1 },
    { year: Number.NaN, month: 1 },
    { year: "2026", month: "12" },
  ])("reads %j as no month", (value) => {
    expect(parseYearMonth(value)).toBeNull();
  });

  it("reads a day as a real YYYY-MM-DD", () => {
    expect(parseDayParam("2026-12-29")).toBe("2026-12-29");
    expect(parseDayParam("2028-02-29")).toBe("2028-02-29");
  });

  it.each([undefined, "", "2026-12-32", "2027-02-29", "2026-12", "2026-2-3", "1999-12-31", ["2026-12-29"]])(
    "reads %j as no day",
    (value) => {
      expect(parseDayParam(value as never)).toBeNull();
    },
  );
});

describe("monthTitle", () => {
  it("names the month and year", () => {
    expect(monthTitle({ year: 2026, month: 12 })).toBe("December 2026");
  });
});

describe("groupLogsByDay", () => {
  const log = (id: string, date: string) => ({ id, date });

  it("groups Logs under the stored day they carry, two Logs on one day included", () => {
    const grouped = groupLogsByDay([
      log("a", "2026-12-20"),
      log("b", "2026-12-22"),
      log("c", "2026-12-20"),
    ]);
    expect(grouped.get("2026-12-20")?.map((l) => l.id)).toEqual(["a", "c"]);
    expect(grouped.get("2026-12-22")?.map((l) => l.id)).toEqual(["b"]);
    expect(grouped.size).toBe(2);
  });

  it("is empty for no Logs", () => {
    expect(groupLogsByDay([]).size).toBe(0);
  });
});
