import { describe, expect, it } from "vitest";

import { inWeekOrder, isWeekday, weekdayLabel, weekdayShortLabel, WEEKDAYS } from "./weekday";

describe("weekdays", () => {
  it("run Monday to Friday", () => {
    expect(WEEKDAYS).toEqual(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"]);
  });

  it("have a full and a short name", () => {
    expect(weekdayLabel("WEDNESDAY")).toBe("Wednesday");
    expect(weekdayShortLabel("WEDNESDAY")).toBe("Wed");
  });

  it("are recognised only by their name", () => {
    expect(isWeekday("FRIDAY")).toBe(true);
    expect(["SATURDAY", "Friday", 5, null, undefined].some(isWeekday)).toBe(false);
  });

  it("are put in week order without duplicates", () => {
    expect(inWeekOrder(["FRIDAY", "MONDAY", "FRIDAY", "TUESDAY"])).toEqual([
      "MONDAY",
      "TUESDAY",
      "FRIDAY",
    ]);
  });
});
