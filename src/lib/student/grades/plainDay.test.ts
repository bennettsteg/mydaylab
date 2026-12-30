import { afterEach, describe, expect, it } from "vitest";

import { formatEntryDate } from "./format";
import { databaseDate, dayOfDatabaseDate, isCalendarDay } from "./plainDay";

const SERVER_ZONES = ["UTC", "Pacific/Auckland", "America/Los_Angeles", "Pacific/Kiritimati"];
const originalZone = process.env.TZ;

afterEach(() => {
  if (originalZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalZone;
});

describe.each(SERVER_ZONES)("a day on a server in %s", (zone) => {
  it.each(["2026-10-14", "2026-12-31", "2026-01-01", "2028-02-29"])(
    "survives the trip to the database and back: %s",
    (day) => {
      process.env.TZ = zone;
      expect(dayOfDatabaseDate(databaseDate(day))).toBe(day);
    },
  );

  it("is stored as the UTC midnight that starts it", () => {
    process.env.TZ = zone;
    expect(databaseDate("2026-12-31").toISOString()).toBe("2026-12-31T00:00:00.000Z");
  });

  it("is shown as the same day", () => {
    process.env.TZ = zone;
    expect(formatEntryDate("2026-12-31")).toBe("Dec 31, 2026");
    expect(formatEntryDate("2026-01-01")).toBe("Jan 1, 2026");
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
