import { afterEach, describe, expect, it } from "vitest";

import { formatEntryDate } from "./format";
import { asLocalDate } from "@/lib/time";

const SERVER_ZONES = ["UTC", "Pacific/Auckland", "America/Los_Angeles", "Pacific/Kiritimati"];
const originalZone = process.env.TZ;

afterEach(() => {
  if (originalZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalZone;
});

describe.each(SERVER_ZONES)("an entry date on a server in %s", (zone) => {
  it("is shown as the same day", () => {
    process.env.TZ = zone;
    expect(formatEntryDate(asLocalDate("2026-12-31"))).toBe("Dec 31, 2026");
    expect(formatEntryDate(asLocalDate("2026-01-01"))).toBe("Jan 1, 2026");
  });
});
