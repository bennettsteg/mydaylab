import { dayFromNumber, dayNumber, type LocalDate } from "@/lib/time";

import { round2 } from "./rounding";

const withoutFloatingPointResidue = (value: number) => Math.round(value * 1e10) / 1e10;

export function niceTicks(min: number, max: number, target: number): number[] {
  const range = max - min;
  let step = 1;
  if (range > 0) {
    const raw = range / Math.max(target, 1);
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    const normalised = raw / magnitude;
    step = withoutFloatingPointResidue((normalised <= 1 ? 1 : normalised <= 2 ? 2 : normalised <= 5 ? 5 : 10) * magnitude);
  }
  const first = Math.floor(withoutFloatingPointResidue(min / step));
  const last = Math.max(Math.ceil(withoutFloatingPointResidue(max / step)), first + 1);
  const ticks: number[] = [];
  for (let k = first; k <= last; k++) ticks.push(withoutFloatingPointResidue(k * step));
  return ticks;
}

export interface ChartLayout {
  width: number;
  height: number;
  margin: { top: number; right: number; bottom: number; left: number };
  xInset: number;
  maxXTicks: number;
}

export interface ChartInputPoint {
  date: LocalDate;
  weight: number;
}

export interface Chart {
  points: { x: number; y: number }[];
  yTicks: { value: number; y: number }[];
  xTicks: { day: LocalDate; x: number }[];
  linePath: string;
}

const Y_INTERVALS = 4;

interface Axis {
  ticks: number[];
  at: (value: number) => number;
}

function valueAxis(weights: number[], layout: ChartLayout): Axis {
  const top = layout.margin.top;
  const bottom = layout.height - layout.margin.bottom;
  const lo = Math.min(...weights);
  const hi = Math.max(...weights);
  const pad = hi === lo ? Math.max(Math.abs(lo) * 0.1, 1) : (hi - lo) * 0.05;
  const ticks = niceTicks(Math.max(lo - pad, 0), hi + pad, Y_INTERVALS);
  const axisMin = ticks[0];
  const axisMax = ticks[ticks.length - 1];
  return {
    ticks,
    at: (weight) => round2(bottom - ((weight - axisMin) / (axisMax - axisMin)) * (bottom - top)),
  };
}

function dateAxis(days: number[], layout: ChartLayout): Axis {
  const left = layout.margin.left;
  const right = layout.width - layout.margin.right;
  const firstDay = Math.min(...days);
  const span = Math.max(...days) - firstDay;
  const plotLeft = left + layout.xInset;
  const plotRight = right - layout.xInset;
  const tickCount = Math.min(span + 1, Math.max(layout.maxXTicks, 2));
  return {
    ticks:
      span === 0
        ? [firstDay]
        : [...new Set(Array.from({ length: tickCount }, (_, i) => firstDay + Math.round((i * span) / (tickCount - 1))))],
    at: (day) =>
      round2(span === 0 ? (left + right) / 2 : plotLeft + ((day - firstDay) / span) * (plotRight - plotLeft)),
  };
}

export function buildChart(points: ChartInputPoint[], layout: ChartLayout): Chart {
  if (points.length === 0) return { points: [], yTicks: [], xTicks: [], linePath: "" };

  const days = points.map((point) => dayNumber(point.date));
  const y = valueAxis(points.map((point) => point.weight), layout);
  const x = dateAxis(days, layout);

  const placed = points.map((point, index) => ({ x: x.at(days[index]), y: y.at(point.weight) }));
  return {
    points: placed,
    yTicks: y.ticks.map((value) => ({ value, y: y.at(value) })),
    xTicks: x.ticks.map((day) => ({ day: dayFromNumber(day), x: x.at(day) })),
    linePath:
      placed.length < 2 ? "" : placed.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" "),
  };
}
