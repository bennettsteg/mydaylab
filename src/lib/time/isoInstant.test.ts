import { describe, expect, it } from "vitest";

import { formatIsoInstant, instantOf, parseIsoInstant } from "./isoInstant";

describe("parseIsoInstant", () => {
  it("keeps a full ISO-8601 instant as it is", () => {
    expect(parseIsoInstant("2026-12-29T16:00:00.000Z")).toBe("2026-12-29T16:00:00.000Z");
  });

  it("writes any text a Date can read in the canonical form", () => {
    expect(parseIsoInstant("2026-12-29T10:00:00-06:00")).toBe("2026-12-29T16:00:00.000Z");
    expect(parseIsoInstant("2026-12-29")).toBe("2026-12-29T00:00:00.000Z");
  });

  it.each(["", "soon", "2026-13-45T00:00:00Z", undefined, null, 5, {}])("refuses %j", (value) => {
    expect(parseIsoInstant(value)).toBeNull();
  });
});

describe("formatIsoInstant / instantOf", () => {
  it("round-trips a Date", () => {
    const date = new Date("2026-12-29T16:00:00Z");
    expect(formatIsoInstant(date)).toBe("2026-12-29T16:00:00.000Z");
    expect(instantOf(formatIsoInstant(date)).getTime()).toBe(date.getTime());
  });
});
