import { describe, expect, it } from "vitest";

import { groupLogsByDay, monthParam, parseDayParam, parseMonthParam, parseYearMonth } from "./month";
import { asLocalDate } from "@/lib/time";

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

describe("groupLogsByDay", () => {
  const log = (id: string, date: string) => ({ id, date: asLocalDate(date) });

  it("groups Logs under the stored day they carry, two Logs on one day included", () => {
    const grouped = groupLogsByDay([
      log("a", "2026-12-20"),
      log("b", "2026-12-22"),
      log("c", "2026-12-20"),
    ]);
    expect(grouped.get(asLocalDate("2026-12-20"))?.map((l) => l.id)).toEqual(["a", "c"]);
    expect(grouped.get(asLocalDate("2026-12-22"))?.map((l) => l.id)).toEqual(["b"]);
    expect(grouped.size).toBe(2);
  });

  it("is empty for no Logs", () => {
    expect(groupLogsByDay([]).size).toBe(0);
  });
});
