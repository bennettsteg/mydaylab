import { describe, expect, it } from "vitest";

import { dayLogLabel, formatSetLine } from "./format";

describe("formatSetLine", () => {
  it("shows weight in the Exercise's unit and the reps", () => {
    expect(formatSetLine(60, 8, "KG")).toBe("60 kg × 8");
    expect(formatSetLine(62.5, 6, "KG")).toBe("62.5 kg × 6");
    expect(formatSetLine(135, 10, "LB")).toBe("135 lb × 10");
  });
});

describe("dayLogLabel", () => {
  it("names a Log by its Workout, or calls a freehand one a workout", () => {
    expect(dayLogLabel("Push day")).toBe("Push day");
    expect(dayLogLabel(null)).toBe("Freehand workout");
  });
});
