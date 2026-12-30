import { describe, expect, it } from "vitest";

import { dayFromNumber, dayNumber, dayOfUtcMidnight, utcMidnightOf } from "./plainDay";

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
