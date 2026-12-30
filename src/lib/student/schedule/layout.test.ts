import { describe, expect, it } from "vitest";

import { formatHourLabel, formatTimeOfDay, layoutDay, placeBlock } from "./layout";
import { asTimeOfDay } from "@/lib/time";

const PX_PER_HOUR = 48;
const MIN_BLOCK_HEIGHT_PX = 20;

describe("placeBlock", () => {
  it("positions a class from the 7 AM top of the grid", () => {
    expect(placeBlock(asTimeOfDay("09:00"), asTimeOfDay("10:30"), PX_PER_HOUR)).toEqual({
      top: 2 * PX_PER_HOUR,
      height: 1.5 * PX_PER_HOUR,
    });
  });

  it("puts a 7 AM class at the very top", () => {
    expect(placeBlock(asTimeOfDay("07:00"), asTimeOfDay("08:00"), PX_PER_HOUR)).toEqual({ top: 0, height: PX_PER_HOUR });
  });

  it("clips a class that starts before 7 AM", () => {
    expect(placeBlock(asTimeOfDay("06:00"), asTimeOfDay("08:00"), PX_PER_HOUR)).toEqual({ top: 0, height: PX_PER_HOUR });
  });

  it("clips a class that runs past 10 PM", () => {
    expect(placeBlock(asTimeOfDay("21:00"), asTimeOfDay("23:00"), PX_PER_HOUR)).toEqual({
      top: (21 - 7) * PX_PER_HOUR,
      height: PX_PER_HOUR,
    });
  });

  it("gives a very short class a readable minimum height", () => {
    expect(placeBlock(asTimeOfDay("08:00"), asTimeOfDay("08:10"), PX_PER_HOUR)).toEqual({
      top: PX_PER_HOUR,
      height: MIN_BLOCK_HEIGHT_PX,
    });
  });

  it("omits a class that lies entirely outside 7 AM-10 PM", () => {
    expect(placeBlock(asTimeOfDay("05:00"), asTimeOfDay("06:30"), PX_PER_HOUR)).toBeNull();
    expect(placeBlock(asTimeOfDay("22:00"), asTimeOfDay("23:00"), PX_PER_HOUR)).toBeNull();
  });

  it("omits a class that ends before it starts", () => {
    expect(placeBlock(asTimeOfDay("10:00"), asTimeOfDay("09:00"), PX_PER_HOUR)).toBeNull();
  });
});

describe("layoutDay", () => {
  const course = (id: string, startTime: string, endTime: string) => ({
    id,
    startTime: asTimeOfDay(startTime),
    endTime: asTimeOfDay(endTime),
  });

  it("gives non-overlapping classes the full column width", () => {
    const blocks = layoutDay(
      [course("a", "09:00", "10:00"), course("b", "10:00", "11:00")],
      PX_PER_HOUR,
    );
    expect(blocks).toEqual([
      { id: "a", top: 2 * PX_PER_HOUR, height: PX_PER_HOUR, overlapColumn: 0, overlapColumnCount: 1 },
      { id: "b", top: 3 * PX_PER_HOUR, height: PX_PER_HOUR, overlapColumn: 0, overlapColumnCount: 1 },
    ]);
  });

  it("places overlapping classes side by side", () => {
    const blocks = layoutDay(
      [course("b", "10:00", "11:00"), course("a", "09:00", "10:30"), course("c", "11:00", "12:00")],
      PX_PER_HOUR,
    );
    const byId = Object.fromEntries(blocks.map((b) => [b.id, b]));
    expect(byId.a).toMatchObject({ overlapColumn: 0, overlapColumnCount: 2 });
    expect(byId.b).toMatchObject({ overlapColumn: 1, overlapColumnCount: 2 });
    expect(byId.c).toMatchObject({ overlapColumn: 0, overlapColumnCount: 1 });
  });

  it("drops classes that fall outside the grid", () => {
    expect(layoutDay([course("early", "05:00", "06:00")], PX_PER_HOUR)).toEqual([]);
  });
});

describe("labels", () => {
  it("formats hour labels in 12-hour time", () => {
    expect(formatHourLabel(7)).toBe("7 AM");
    expect(formatHourLabel(12)).toBe("12 PM");
    expect(formatHourLabel(13)).toBe("1 PM");
    expect(formatHourLabel(22)).toBe("10 PM");
  });

  it("formats a class time of day", () => {
    expect(formatTimeOfDay(asTimeOfDay("09:05"))).toBe("9:05 AM");
    expect(formatTimeOfDay(asTimeOfDay("00:30"))).toBe("12:30 AM");
    expect(formatTimeOfDay(asTimeOfDay("13:45"))).toBe("1:45 PM");
  });
});
