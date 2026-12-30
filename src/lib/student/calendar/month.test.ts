import { describe, expect, it } from "vitest";

import { groupByDueDay, monthOf } from "./month";
import { asLocalDate } from "@/lib/time";

describe("monthOf", () => {
  it("reads the month an instant falls in for the given timezone", () => {
    const instant = new Date("2026-10-31T23:00:00-04:00");
    expect(monthOf(instant, "UTC")).toEqual({ year: 2026, month: 11 });
    expect(monthOf(instant, "America/New_York")).toEqual({ year: 2026, month: 10 });
  });
});

describe("groupByDueDay", () => {
  const item = (id: string, dueAt: string) => ({ id, dueAt: new Date(dueAt) });

  it("groups by the local calendar day, soonest first within a day", () => {
    const grouped = groupByDueDay(
      [
        item("late", "2026-10-27T22:00:00Z"),
        item("other-day", "2026-10-29T12:00:00Z"),
        item("early", "2026-10-27T08:00:00Z"),
      ],
      "UTC",
    );
    expect(grouped.get(asLocalDate("2026-10-27"))?.map((a) => a.id)).toEqual(["early", "late"]);
    expect(grouped.get(asLocalDate("2026-10-29"))?.map((a) => a.id)).toEqual(["other-day"]);
    expect(grouped.size).toBe(2);
  });

  it("puts an 11:59 PM New York deadline on its own local day, not the UTC day", () => {
    const due = item("a", "2026-10-28T03:59:00Z");
    expect(groupByDueDay([due], "America/New_York").has(asLocalDate("2026-10-27"))).toBe(true);
    expect(groupByDueDay([due], "UTC").has(asLocalDate("2026-10-28"))).toBe(true);
  });
});
