import { describe, expect, it } from "vitest";

import { buildProgression, type ProgressionSet } from "./progression";

let n = 0;
/** A ticked Set in a Log; `created` orders Logs that share a day. */
const set = (
  logId: string,
  date: string,
  weight: number,
  reps: number,
  created = "2026-12-01T10:00:00Z",
): ProgressionSet => ({
  id: `s${n++}`,
  logId,
  logDate: date,
  logCreatedAt: new Date(created),
  weight,
  reps,
});

describe("buildProgression", () => {
  it("has no points and no summary without Sets", () => {
    expect(buildProgression([])).toEqual({ points: [], summary: null });
  });

  it("a single Log is one point; start, current and best are the same and change is 0", () => {
    const { points, summary } = buildProgression([set("a", "2026-12-01", 50, 8)]);
    expect(points).toEqual([{ logId: "a", date: "2026-12-01", weight: 50, reps: 8 }]);
    expect(summary).toEqual({ start: 50, current: 50, change: 0, best: 50 });
  });

  it("takes the heaviest Set of each Log, with that Set's reps", () => {
    const { points } = buildProgression([
      set("a", "2026-12-01", 40, 12),
      set("a", "2026-12-01", 50, 6),
      set("a", "2026-12-01", 45, 10),
    ]);
    expect(points).toEqual([{ logId: "a", date: "2026-12-01", weight: 50, reps: 6 }]);
  });

  it("50 then 55 gives start 50, current 55, change +5 and best 55", () => {
    const { points, summary } = buildProgression([
      set("a", "2026-12-01", 50, 8),
      set("b", "2026-12-08", 55, 5),
    ]);
    expect(points.map((p) => p.weight)).toEqual([50, 55]);
    expect(summary).toEqual({ start: 50, current: 55, change: 5, best: 55 });
  });

  it("a later drop keeps the best at the earlier peak", () => {
    const { summary } = buildProgression([
      set("a", "2026-12-01", 50, 8),
      set("b", "2026-12-08", 60, 5),
      set("c", "2026-12-15", 52.5, 8),
    ]);
    expect(summary).toEqual({ start: 50, current: 52.5, change: 2.5, best: 60 });
  });

  it("a lighter second Log is a negative change", () => {
    const { summary } = buildProgression([
      set("a", "2026-12-01", 60, 5),
      set("b", "2026-12-08", 55, 5),
    ]);
    expect(summary).toEqual({ start: 60, current: 55, change: -5, best: 60 });
  });

  it("ties on weight within a Log carry the reps of the Set with most reps", () => {
    const { points } = buildProgression([
      set("a", "2026-12-01", 50, 5),
      set("a", "2026-12-01", 50, 8),
      set("a", "2026-12-01", 50, 6),
    ]);
    expect(points[0]).toMatchObject({ weight: 50, reps: 8 });
  });

  it("equal weights across Logs are still one point per Log", () => {
    const { points, summary } = buildProgression([
      set("a", "2026-12-01", 50, 8),
      set("b", "2026-12-08", 50, 8),
    ]);
    expect(points).toHaveLength(2);
    expect(summary).toEqual({ start: 50, current: 50, change: 0, best: 50 });
  });

  it("orders by Log date, whatever order the Sets arrive in", () => {
    const { points } = buildProgression([
      set("c", "2026-12-15", 60, 5),
      set("a", "2026-12-01", 50, 8),
      set("b", "2026-12-08", 55, 5),
    ]);
    expect(points.map((p) => p.logId)).toEqual(["a", "b", "c"]);
  });

  it("orders Logs on the same day by creation time, so the later one is current", () => {
    const { points, summary } = buildProgression([
      set("evening", "2026-12-01", 55, 5, "2026-12-01T19:00:00Z"),
      set("morning", "2026-12-01", 50, 8, "2026-12-01T07:00:00Z"),
    ]);
    expect(points.map((p) => p.logId)).toEqual(["morning", "evening"]);
    expect(summary).toMatchObject({ start: 50, current: 55 });
  });

  it("a backdated Log sits by its date, not by when it was created", () => {
    const { points } = buildProgression([
      set("recent", "2026-12-10", 55, 5, "2026-12-10T10:00:00Z"),
      set("backdated", "2026-12-02", 50, 8, "2026-12-12T10:00:00Z"),
    ]);
    expect(points.map((p) => p.logId)).toEqual(["backdated", "recent"]);
  });

  it("does not drift on decimal changes", () => {
    const { summary } = buildProgression([
      set("a", "2026-12-01", 52.3, 8),
      set("b", "2026-12-08", 52.6, 8),
    ]);
    expect(summary?.change).toBe(0.3);
  });
});
