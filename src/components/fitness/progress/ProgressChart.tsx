"use client";

import { useId, useState } from "react";

import type { ExerciseUnit } from "@/lib/fitness/exercises/validation";
import { formatLogDay } from "@/lib/fitness/logs/format";
import { buildChart, type ChartLayout } from "@/lib/fitness/progress/chart";
import { formatAxisDay, formatWeight } from "@/lib/fitness/progress/format";
import type { ProgressionPoint } from "@/lib/fitness/progress/progression";

// Drawn in a 400 x 260 box that scales to the width available: on a 360px phone that is about
// 0.9, so 12-unit text stays near 11px. Colours are theme tokens, set through classes.
const LAYOUT: ChartLayout = {
  width: 400,
  height: 260,
  margin: { top: 14, right: 16, bottom: 34, left: 46 },
  xInset: 14,
  maxXTicks: 4,
};

/**
 * The strength line chart: one dot per Workout Log, joined by a line, on a date scale. Hover,
 * tap, or focus a dot (Tab, then arrow keys move between dots) to see its date, weight and reps.
 * The SVG has a title and description, and the same numbers are in a table under it for screen
 * readers and anyone who prefers them.
 */
export function ProgressChart({
  points,
  unit,
  exerciseName,
}: {
  points: ProgressionPoint[];
  unit: ExerciseUnit;
  exerciseName: string;
}) {
  const id = useId();
  const [active, setActive] = useState<number | null>(null);

  const chart = buildChart(points, LAYOUT);
  const spansYears = points[0].date.slice(0, 4) !== points[points.length - 1].date.slice(0, 4);
  const { width, height, margin } = LAYOUT;
  const bottom = height - margin.bottom;
  const shown = active === null ? null : points[active];
  const shownAt = active === null ? null : chart.points[active];

  const first = points[0];
  const last = points[points.length - 1];
  const description =
    points.length === 1
      ? `One workout log: ${formatWeight(first.weight, unit)} on ${formatLogDay(first.date)}.`
      : `${points.length} workout logs from ${formatLogDay(first.date)} to ${formatLogDay(last.date)}, from ${formatWeight(first.weight, unit)} to ${formatWeight(last.weight, unit)}.`;

  const focusPoint = (index: number) => {
    setActive(index);
    document.getElementById(`${id}-point-${index}`)?.focus();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-labelledby={`${id}-title ${id}-desc`}
          className="block h-auto w-full touch-manipulation select-none"
          onMouseLeave={() => setActive(null)}
        >
          <title id={`${id}-title`}>{`${exerciseName}: heaviest set per workout log`}</title>
          <desc id={`${id}-desc`}>{description}</desc>

          {chart.yTicks.map((tick) => (
            <g key={tick.value}>
              <line
                x1={margin.left}
                x2={width - margin.right}
                y1={tick.y}
                y2={tick.y}
                className="stroke-border"
                strokeWidth={1}
              />
              <text
                x={margin.left - 8}
                y={tick.y}
                textAnchor="end"
                dominantBaseline="central"
                fontSize={12}
                className="fill-muted-foreground"
              >
                {tick.value}
              </text>
            </g>
          ))}
          <text
            x={4}
            y={margin.top - 2}
            fontSize={11}
            className="fill-muted-foreground"
            aria-hidden="true"
          >
            {unit === "KG" ? "kg" : "lb"}
          </text>

          {chart.xTicks.map((tick) => (
            <text
              key={tick.day}
              x={tick.x}
              y={bottom + 20}
              textAnchor="middle"
              fontSize={12}
              className="fill-muted-foreground"
            >
              {formatAxisDay(tick.day, spansYears)}
            </text>
          ))}

          {chart.linePath && (
            <path
              d={chart.linePath}
              fill="none"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              className="stroke-primary"
            />
          )}

          {chart.points.map((point, index) => (
            <g
              key={points[index].logId}
              id={`${id}-point-${index}`}
              tabIndex={0}
              role="button"
              aria-pressed={active === index}
              aria-label={`${formatLogDay(points[index].date)}: ${formatWeight(points[index].weight, unit)} for ${points[index].reps} ${points[index].reps === 1 ? "rep" : "reps"}`}
              className="cursor-pointer outline-none [&:focus-visible>circle:last-child]:stroke-ring"
              onMouseEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive((current) => (current === index ? null : current))}
              onClick={() => setActive((current) => (current === index ? null : index))}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight" && index < points.length - 1) {
                  event.preventDefault();
                  focusPoint(index + 1);
                } else if (event.key === "ArrowLeft" && index > 0) {
                  event.preventDefault();
                  focusPoint(index - 1);
                } else if (event.key === "Escape") {
                  setActive(null);
                }
              }}
            >
              {/* A 44px-wide touch target around the dot. */}
              <circle cx={point.x} cy={point.y} r={22} fill="transparent" />
              <circle
                cx={point.x}
                cy={point.y}
                r={active === index ? 7 : 5}
                strokeWidth={2}
                className="fill-background stroke-primary"
              />
              <circle
                cx={point.x}
                cy={point.y}
                r={active === index ? 10 : 8}
                fill="none"
                strokeWidth={2}
                className="stroke-transparent"
              />
            </g>
          ))}
        </svg>

        {shown && shownAt && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-border bg-popover px-3 py-2 text-sm whitespace-nowrap text-popover-foreground shadow-lg"
            style={{
              left: `${Math.min(Math.max((shownAt.x / width) * 100, 22), 78)}%`,
              top: `calc(${(shownAt.y / height) * 100}% - 14px)`,
            }}
          >
            <p className="text-xs text-muted-foreground">{formatLogDay(shown.date)}</p>
            <p className="font-semibold">
              {formatWeight(shown.weight, unit)} × {shown.reps} {shown.reps === 1 ? "rep" : "reps"}
            </p>
          </div>
        )}
      </div>

      <details className="rounded-lg border border-border bg-card text-sm">
        <summary className="cursor-pointer px-3 py-2 font-medium">View as a table</summary>
        <table className="w-full border-t border-border text-left">
          <caption className="sr-only">{`${exerciseName}: heaviest set in each workout log`}</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                Date
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Weight
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Reps
              </th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.logId} className="border-t border-border">
                <th scope="row" className="px-3 py-2 font-normal">
                  {formatLogDay(point.date)}
                </th>
                <td className="px-3 py-2">{formatWeight(point.weight, unit)}</td>
                <td className="px-3 py-2">{point.reps}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
