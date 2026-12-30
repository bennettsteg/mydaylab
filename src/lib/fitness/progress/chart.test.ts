import { describe, expect, it } from "vitest";

import { buildChart, niceTicks, type ChartLayout } from "./chart";
import { asLocalDate } from "@/lib/time";

const layout: ChartLayout = {
  width: 400,
  height: 260,
  margin: { top: 12, right: 16, bottom: 32, left: 44 },
  xInset: 12,
  maxXTicks: 4,
};

const axisLeft = layout.margin.left;
const axisRight = layout.width - layout.margin.right;
const plotLeft = axisLeft + layout.xInset;
const plotRight = axisRight - layout.xInset;
const plotTop = layout.margin.top;
const plotBottom = layout.height - layout.margin.bottom;
const plotHeight = plotBottom - plotTop;
const middleX = (axisLeft + axisRight) / 2;
const middleY = (plotTop + plotBottom) / 2;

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
        { date: asLocalDate("2026-12-01"), weight: 50 },
        { date: asLocalDate("2026-12-08"), weight: 55 },
      ],
      layout,
    );
    expect(chart.yTicks.map((t) => t.value)).toEqual([48, 50, 52, 54, 56]);
    const fiftyY = plotBottom - (2 / 8) * plotHeight;
    const fiftyFiveY = plotBottom - (7 / 8) * plotHeight;
    expect(chart.points).toEqual([
      { x: plotLeft, y: fiftyY },
      { x: plotRight, y: fiftyFiveY },
    ]);
    expect(chart.yTicks[0]).toEqual({ value: 48, y: plotBottom });
    expect(chart.yTicks[4]).toEqual({ value: 56, y: plotTop });
    expect(chart.linePath).toBe(`M${plotLeft} ${fiftyY} L${plotRight} ${fiftyFiveY}`);
  });

  it("spaces points by date, not by session count", () => {
    const chart = buildChart(
      [
        { date: asLocalDate("2026-12-01"), weight: 50 },
        { date: asLocalDate("2026-12-02"), weight: 52 },
        { date: asLocalDate("2026-12-31"), weight: 60 },
      ],
      layout,
    );
    const [a, b, c] = chart.points.map((p) => p.x);
    expect(a).toBe(plotLeft);
    expect(c).toBe(plotRight);
    expect(b).toBeCloseTo(plotLeft + (plotRight - plotLeft) / 30, 1);
  });

  it("labels the date axis from first to last day", () => {
    const chart = buildChart(
      [
        { date: asLocalDate("2026-12-01"), weight: 50 },
        { date: asLocalDate("2026-12-08"), weight: 55 },
      ],
      layout,
    );
    expect(chart.xTicks.map((t) => t.day)).toEqual([
      "2026-12-01",
      "2026-12-03",
      "2026-12-06",
      "2026-12-08",
    ]);
    expect(chart.xTicks[0].x).toBe(plotLeft);
    expect(chart.xTicks[3].x).toBe(plotRight);
  });

  it("one point sits in the middle of the plot with a padded value axis and no line", () => {
    const chart = buildChart([{ date: asLocalDate("2026-12-01"), weight: 50 }], layout);
    expect(chart.points).toEqual([{ x: middleX, y: middleY }]);
    expect(chart.yTicks.map((t) => t.value)).toEqual([45, 50, 55]);
    expect(chart.xTicks).toEqual([{ day: "2026-12-01", x: middleX }]);
    expect(chart.linePath).toBe("");
  });

  it("points on one day share an x and still get a line", () => {
    const chart = buildChart(
      [
        { date: asLocalDate("2026-12-01"), weight: 50 },
        { date: asLocalDate("2026-12-01"), weight: 55 },
      ],
      layout,
    );
    expect(chart.points.map((p) => p.x)).toEqual([middleX, middleX]);
    expect(chart.points[0].y).toBeGreaterThan(chart.points[1].y);
    expect(chart.xTicks).toHaveLength(1);
  });

  it("equal weights draw a flat line inside the plot", () => {
    const chart = buildChart(
      [
        { date: asLocalDate("2026-12-01"), weight: 50 },
        { date: asLocalDate("2026-12-08"), weight: 50 },
      ],
      layout,
    );
    expect(chart.points[0].y).toBe(chart.points[1].y);
    expect(chart.points[0].y).toBeGreaterThan(plotTop);
    expect(chart.points[0].y).toBeLessThan(plotBottom);
  });

  it("never draws the value axis below zero", () => {
    const chart = buildChart([{ date: asLocalDate("2026-12-01"), weight: 0.5 }], layout);
    expect(Math.min(...chart.yTicks.map((t) => t.value))).toBeGreaterThanOrEqual(0);
  });

  it("returns an empty chart for no points", () => {
    expect(buildChart([], layout)).toEqual({ points: [], yTicks: [], xTicks: [], linePath: "" });
  });
});
