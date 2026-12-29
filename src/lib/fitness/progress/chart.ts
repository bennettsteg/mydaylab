/**
 * The maths behind the Progress line chart: a date scale across, a weight scale up, tick values
 * and point positions in SVG units. Pure, so the component only draws what this returns.
 */

const MS_PER_DAY = 86_400_000;

/** Whole days since 1970-01-01 for a plain `YYYY-MM-DD` day (read at UTC midnight, so no zone or DST). */
export function dayNumber(day: string): number {
  return Math.round(Date.parse(`${day}T00:00:00Z`) / MS_PER_DAY);
}

export function dayString(days: number): string {
  return new Date(days * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Keeps `k * step` free of floating-point residue (0.1 * 3 is 0.30000000000000004). */
const clean = (value: number) => Math.round(value * 1e10) / 1e10;
const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Evenly spaced round values (a step of 1, 2 or 5 times a power of ten) that cover [min, max],
 * aiming for about `target` intervals. Always at least two ticks.
 */
export function niceTicks(min: number, max: number, target: number): number[] {
  const range = max - min;
  let step = 1;
  if (range > 0) {
    const raw = range / Math.max(target, 1);
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    const normalised = raw / magnitude;
    step = clean((normalised <= 1 ? 1 : normalised <= 2 ? 2 : normalised <= 5 ? 5 : 10) * magnitude);
  }
  const first = Math.floor(clean(min / step));
  const last = Math.max(Math.ceil(clean(max / step)), first + 1);
  const ticks: number[] = [];
  for (let k = first; k <= last; k++) ticks.push(clean(k * step));
  return ticks;
}

export interface ChartLayout {
  width: number;
  height: number;
  margin: { top: number; right: number; bottom: number; left: number };
  /** Space kept clear inside the plot on both sides, so end points don't sit on the axes. */
  xInset: number;
  /** Most date labels along the bottom. */
  maxXTicks: number;
}

export interface ChartInputPoint {
  /** `YYYY-MM-DD` */
  date: string;
  weight: number;
}

export interface Chart {
  /** One per input point, in order. */
  points: { x: number; y: number }[];
  yTicks: { value: number; y: number }[];
  xTicks: { day: string; x: number }[];
  /** An SVG path through the points; empty for fewer than two. */
  linePath: string;
}

const Y_INTERVALS = 4;

export function buildChart(points: ChartInputPoint[], layout: ChartLayout): Chart {
  if (points.length === 0) return { points: [], yTicks: [], xTicks: [], linePath: "" };

  const { width, height, margin, xInset, maxXTicks } = layout;
  const left = margin.left;
  const right = width - margin.right;
  const top = margin.top;
  const bottom = height - margin.bottom;

  // Value axis: the data's range with a little air so the lightest point isn't on the baseline,
  // widened to round ticks. One weight (or all equal) gets a band around it. Never below zero.
  const weights = points.map((point) => point.weight);
  const lo = Math.min(...weights);
  const hi = Math.max(...weights);
  const pad = hi === lo ? Math.max(Math.abs(lo) * 0.1, 1) : (hi - lo) * 0.05;
  const ticks = niceTicks(Math.max(lo - pad, 0), hi + pad, Y_INTERVALS);
  const axisMin = ticks[0];
  const axisMax = ticks[ticks.length - 1];
  const yOf = (weight: number) =>
    round2(bottom - ((weight - axisMin) / (axisMax - axisMin)) * (bottom - top));

  // Date axis: first day to last day, linear in days. A single day sits in the middle.
  const days = points.map((point) => dayNumber(point.date));
  const firstDay = Math.min(...days);
  const lastDay = Math.max(...days);
  const span = lastDay - firstDay;
  const plotLeft = left + xInset;
  const plotRight = right - xInset;
  const xOf = (day: number) =>
    round2(span === 0 ? (left + right) / 2 : plotLeft + ((day - firstDay) / span) * (plotRight - plotLeft));

  const tickCount = Math.min(span + 1, Math.max(maxXTicks, 2));
  const tickDays =
    span === 0
      ? [firstDay]
      : [...new Set(Array.from({ length: tickCount }, (_, i) => firstDay + Math.round((i * span) / (tickCount - 1))))];

  const placed = points.map((point, index) => ({ x: xOf(days[index]), y: yOf(point.weight) }));
  return {
    points: placed,
    yTicks: ticks.map((value) => ({ value, y: yOf(value) })),
    xTicks: tickDays.map((day) => ({ day: dayString(day), x: xOf(day) })),
    linePath:
      placed.length < 2 ? "" : placed.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" "),
  };
}
