import { describe, expect, it } from "vitest";

import { buildChart, dayNumber, dayString, niceTicks, type ChartLayout } from "./chart";

// Plot area: x 44..384 (inset 12 so points clear the axes: 56..372), y 12..228.
const layout: ChartLayout = {
  width: 400,
  height: 260,
  margin: { top: 12, right: 16, bottom: 32, left: 44 },
  xInset: 12,
  maxXTicks: 4,
};

describe("dayNumber / dayString", () => {
  it("count whole days and round-trip", () => {
    expect(dayNumber("2026-12-08") - dayNumber("2026-12-01")).toBe(7);
    expect(dayNumber("2027-01-01") - dayNumber("2026-12-31")).toBe(1);
    expect(dayNumber("2028-03-01") - dayNumber("2028-02-28")).toBe(2); // leap year
    expect(dayString(dayNumber("2026-12-29"))).toBe("2026-12-29");
  });
});

describe("niceTicks", () => {
  it("steps by 1, 2 or 5 times a power of ten and covers the range", () => {
    expect(niceTicks(48.4, 55.2, 4)).toEqual([48, 50, 52, 54, 56]);
    expect(niceTicks(0, 100, 4)).toEqual([0, 50, 100]);
    expect(niceTicks(100, 240, 4)).toEqual([100, 150, 200, 250]);
  });

  it("never returns fewer than two ticks, even for an empty range", () => {
    expect(niceTicks(50, 50, 4).length).toBeGreaterThanOrEqual(2);
    expect(niceTicks(50, 50, 4)[0]).toBeLessThanOrEqual(50);
  });

  it("has no floating-point residue", () => {
    expect(niceTicks(0.1, 0.5, 4)).toEqual([0.1, 0.2, 0.3, 0.4, 0.5]);
  });
});

describe("buildChart", () => {
  it("positions two points on a date scale, lowest weight lowest on screen", () => {
    const chart = buildChart(
      [
        { date: "2026-12-01", weight: 50 },
        { date: "2026-12-08", weight: 55 },
      ],
      layout,
    );
    // Value axis 48..56 over y 228..12: 50 is a quarter up, 55 seven eighths up.
    expect(chart.yTicks.map((t) => t.value)).toEqual([48, 50, 52, 54, 56]);
    expect(chart.points).toEqual([
      { x: 56, y: 174 },
      { x: 372, y: 39 },
    ]);
    expect(chart.yTicks[0]).toEqual({ value: 48, y: 228 });
    expect(chart.yTicks[4]).toEqual({ value: 56, y: 12 });
    expect(chart.linePath).toBe("M56 174 L372 39");
  });

  it("spaces points by date, not by session count", () => {
    const chart = buildChart(
      [
        { date: "2026-12-01", weight: 50 },
        { date: "2026-12-02", weight: 52 },
        { date: "2026-12-31", weight: 60 },
      ],
      layout,
    );
    const [a, b, c] = chart.points.map((p) => p.x);
    expect(a).toBe(56);
    expect(c).toBe(372);
    expect(b).toBeCloseTo(56 + 316 / 30, 1);
  });

  it("labels the date axis from first to last day", () => {
    const chart = buildChart(
      [
        { date: "2026-12-01", weight: 50 },
        { date: "2026-12-08", weight: 55 },
      ],
      layout,
    );
    expect(chart.xTicks.map((t) => t.day)).toEqual([
      "2026-12-01",
      "2026-12-03",
      "2026-12-06",
      "2026-12-08",
    ]);
    expect(chart.xTicks[0].x).toBe(56);
    expect(chart.xTicks[3].x).toBe(372);
  });

  it("one point sits in the middle of the plot with a padded value axis and no line", () => {
    const chart = buildChart([{ date: "2026-12-01", weight: 50 }], layout);
    expect(chart.points).toEqual([{ x: 214, y: 120 }]);
    expect(chart.yTicks.map((t) => t.value)).toEqual([45, 50, 55]);
    expect(chart.xTicks).toEqual([{ day: "2026-12-01", x: 214 }]);
    expect(chart.linePath).toBe("");
  });

  it("points on one day share an x and still get a line", () => {
    const chart = buildChart(
      [
        { date: "2026-12-01", weight: 50 },
        { date: "2026-12-01", weight: 55 },
      ],
      layout,
    );
    expect(chart.points.map((p) => p.x)).toEqual([214, 214]);
    expect(chart.points[0].y).toBeGreaterThan(chart.points[1].y);
    expect(chart.xTicks).toHaveLength(1);
  });

  it("equal weights draw a flat line inside the plot", () => {
    const chart = buildChart(
      [
        { date: "2026-12-01", weight: 50 },
        { date: "2026-12-08", weight: 50 },
      ],
      layout,
    );
    expect(chart.points[0].y).toBe(chart.points[1].y);
    expect(chart.points[0].y).toBeGreaterThan(12);
    expect(chart.points[0].y).toBeLessThan(228);
  });

  it("never draws the value axis below zero", () => {
    const chart = buildChart([{ date: "2026-12-01", weight: 0.5 }], layout);
    expect(Math.min(...chart.yTicks.map((t) => t.value))).toBeGreaterThanOrEqual(0);
  });

  it("returns an empty chart for no points", () => {
    expect(buildChart([], layout)).toEqual({ points: [], yTicks: [], xTicks: [], linePath: "" });
  });
});
