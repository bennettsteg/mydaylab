import { describe, expect, it } from "vitest";

import { daysAgoLabel, daysSince, exerciseSummary, logsInWeek, weekDots } from "./dates";
import { asLocalDate, weekContaining } from "@/lib/time";

describe("daysSince", () => {
  it("is 0 for the same day, 1 for yesterday and 3 for three days earlier", () => {
    expect(daysSince(asLocalDate("2026-12-29"), asLocalDate("2026-12-29"))).toBe(0);
    expect(daysSince(asLocalDate("2026-12-28"), asLocalDate("2026-12-29"))).toBe(1);
    expect(daysSince(asLocalDate("2026-12-26"), asLocalDate("2026-12-29"))).toBe(3);
  });

  it("counts across month and year ends and leap days", () => {
    expect(daysSince(asLocalDate("2026-12-31"), asLocalDate("2027-01-01"))).toBe(1);
    expect(daysSince(asLocalDate("2028-02-28"), asLocalDate("2028-03-01"))).toBe(2);
    expect(daysSince(asLocalDate("2026-01-01"), asLocalDate("2026-12-29"))).toBe(362);
  });

  it("is unaffected by daylight saving, which only ever moves instants, not stored days", () => {
    const beforeSpringForward = asLocalDate("2026-03-07");
    const afterSpringForward = asLocalDate("2026-03-09");
    const beforeAutumnBack = asLocalDate("2026-10-31");
    const afterAutumnBack = asLocalDate("2026-11-02");
    expect(daysSince(beforeSpringForward, afterSpringForward)).toBe(2);
    expect(daysSince(beforeAutumnBack, afterAutumnBack)).toBe(2);
  });

  it("is negative for a day after today, as after moving to an earlier timezone", () => {
    expect(daysSince(asLocalDate("2026-12-30"), asLocalDate("2026-12-29"))).toBe(-1);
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

const week = weekContaining(asLocalDate("2026-12-31"));

describe("weekDots", () => {
  it("lists Monday to Sunday with their names and the days marked", () => {
    const dots = weekDots(week, asLocalDate("2026-12-31"), []);
    expect(dots.map((d) => d.date)).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    expect(dots.map((d) => d.weekday)[0]).toBe("Monday");
    expect(dots.map((d) => d.weekday)[6]).toBe("Sunday");
    expect(dots.filter((d) => d.isToday).map((d) => d.date)).toEqual(["2026-12-31"]);
  });

  it("counts the Logs on each day, several on one day included", () => {
    const logs = [asLocalDate("2026-12-28"), asLocalDate("2026-12-29"), asLocalDate("2026-12-29")];
    expect(weekDots(week, asLocalDate("2026-12-31"), logs).map((d) => d.logCount)).toEqual([
      1, 2, 0, 0, 0, 0, 0,
    ]);
  });
});

describe("logsInWeek", () => {
  it("totals the Logs over the week", () => {
    const logs = [asLocalDate("2026-12-28"), asLocalDate("2026-12-29"), asLocalDate("2026-12-29")];
    expect(logsInWeek(weekDots(week, asLocalDate("2026-12-31"), logs))).toBe(3);
    expect(logsInWeek(weekDots(week, asLocalDate("2026-12-31"), []))).toBe(0);
  });
});

describe("exerciseSummary", () => {
  it("lists up to two names and counts the rest", () => {
    expect(exerciseSummary([])).toBe("No exercises yet");
    expect(exerciseSummary(["Bench"])).toBe("Bench");
    expect(exerciseSummary(["Bench", "Row"])).toBe("Bench, Row");
    expect(exerciseSummary(["Bench", "Row", "Curl", "Dip", "Fly"])).toBe("Bench, Row +3");
  });
});
