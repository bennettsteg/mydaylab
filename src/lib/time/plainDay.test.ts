import { afterEach, describe, expect, it } from "vitest";

import {
  addDays,
  dayFromNumber,
  dayNumber,
  dayOfUtcMidnight,
  isCalendarDay,
  utcMidnightOf,
} from "./plainDay";

describe("utcMidnightOf / dayOfUtcMidnight", () => {
  it("stores a plain day as its UTC midnight and reads the same day back", () => {
    expect(utcMidnightOf("2026-12-29").toISOString()).toBe("2026-12-29T00:00:00.000Z");
    expect(dayOfUtcMidnight(new Date("2026-12-29T00:00:00Z"))).toBe("2026-12-29");
    expect(dayOfUtcMidnight(utcMidnightOf("2028-02-29"))).toBe("2028-02-29");
  });
});

describe("dayNumber / dayFromNumber", () => {
  it("count whole days and round-trip", () => {
    expect(dayNumber("1970-01-01")).toBe(0);
    expect(dayNumber("2026-12-08") - dayNumber("2026-12-01")).toBe(7);
    expect(dayNumber("2027-01-01") - dayNumber("2026-12-31")).toBe(1);
    expect(dayNumber("2028-03-01") - dayNumber("2028-02-28")).toBe(2);
    expect(dayFromNumber(dayNumber("2026-12-29"))).toBe("2026-12-29");
  });
});

describe("addDays", () => {
  it("moves a plain day forward and back", () => {
    expect(addDays("2026-12-29", 1)).toBe("2026-12-30");
    expect(addDays("2026-12-29", -1)).toBe("2026-12-28");
    expect(addDays("2026-12-29", 0)).toBe("2026-12-29");
  });

  it("crosses month, year and leap-day boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2026-03-07", 2)).toBe("2026-03-09");
  });
});

describe("isCalendarDay", () => {
  it("accepts real days, leap day included", () => {
    expect(isCalendarDay("2026-10-14")).toBe(true);
    expect(isCalendarDay("2028-02-29")).toBe(true);
  });

  it("rejects days the calendar does not have and other formats", () => {
    expect(isCalendarDay("2026-02-31")).toBe(false);
    expect(isCalendarDay("2027-02-29")).toBe(false);
    expect(isCalendarDay("2026-13-01")).toBe(false);
    expect(isCalendarDay("2026-00-10")).toBe(false);
    expect(isCalendarDay("10/14/2026")).toBe(false);
    expect(isCalendarDay("2026-10-14T00:00:00Z")).toBe(false);
  });
});

describe.each(["UTC", "Pacific/Auckland", "America/Los_Angeles", "Pacific/Kiritimati"])(
  "a plain day on a server in %s",
  (zone) => {
    const originalZone = process.env.TZ;
    afterEach(() => {
      if (originalZone === undefined) delete process.env.TZ;
      else process.env.TZ = originalZone;
    });

    it.each(["2026-10-14", "2026-12-31", "2026-01-01", "2028-02-29"])(
      "survives the trip to its UTC midnight and back: %s",
      (day) => {
        process.env.TZ = zone;
        expect(dayOfUtcMidnight(utcMidnightOf(day))).toBe(day);
        expect(utcMidnightOf(day).toISOString()).toBe(`${day}T00:00:00.000Z`);
        expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
      },
    );
  },
);
