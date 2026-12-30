import { describe, expect, it } from "vitest";

import { formatAxisDay, formatChange, formatWeight } from "./format";
import { asLocalDate } from "@/lib/time";

describe("formatWeight", () => {
  it("shows the number as entered with the Exercise's unit", () => {
    expect(formatWeight(50, "KG")).toBe("50 kg");
    expect(formatWeight(52.5, "KG")).toBe("52.5 kg");
    expect(formatWeight(225, "LB")).toBe("225 lb");
  });
});

describe("formatChange", () => {
  it("signs the change", () => {
    expect(formatChange(5, "KG")).toBe("+5 kg");
    expect(formatChange(-2.5, "LB")).toBe("-2.5 lb");
    expect(formatChange(0, "KG")).toBe("0 kg");
  });
});

describe("formatAxisDay", () => {
  it("is a short month and day, with a two-digit year only when asked", () => {
    expect(formatAxisDay(asLocalDate("2026-12-29"), false)).toBe("Dec 29");
    expect(formatAxisDay(asLocalDate("2026-12-29"), true)).toBe("Dec 29 ’26");
    expect(formatAxisDay(asLocalDate("2027-01-01"), false)).toBe("Jan 1");
  });
});
