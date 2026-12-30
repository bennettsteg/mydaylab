import { describe, expect, it } from "vitest";

import { formatLogDay, setCountLabel } from "./format";
import { asLocalDate } from "@/lib/time";

describe("formatLogDay", () => {
  it("writes a stored local date as weekday, month and day, whatever the server's zone", () => {
    expect(formatLogDay(asLocalDate("2026-12-29"))).toBe("Tue, Dec 29");
    expect(formatLogDay(asLocalDate("2026-01-01"))).toBe("Thu, Jan 1");
    expect(formatLogDay(asLocalDate("2024-02-29"))).toBe("Thu, Feb 29");
  });
});

describe("setCountLabel", () => {
  it("pluralises", () => {
    expect(setCountLabel(0)).toBe("No sets yet");
    expect(setCountLabel(1)).toBe("1 set");
    expect(setCountLabel(12)).toBe("12 sets");
  });
});
