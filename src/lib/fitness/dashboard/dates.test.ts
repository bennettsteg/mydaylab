import { describe, expect, it } from "vitest";

import { daysAgoLabel, daysSince } from "./dates";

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
