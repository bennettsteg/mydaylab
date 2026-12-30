import { describe, expect, it } from "vitest";

import { asLocalDate } from "@/lib/time";

import { formatPrevious, latestLogPerExercise, type PrefillCandidate } from "./prefill";

const at = (exerciseId: string, logId: string, localDate: string, created: string): PrefillCandidate => ({
  exerciseId,
  logId,
  localDate: asLocalDate(localDate),
  createdAt: new Date(created),
});

describe("latestLogPerExercise", () => {
  it("picks the Log with the latest day for each Exercise", () => {
    const picked = latestLogPerExercise([
      at("bench", "old", "2026-12-01", "2026-12-01T10:00:00Z"),
      at("bench", "new", "2026-12-20", "2026-12-20T10:00:00Z"),
      at("bench", "mid", "2026-12-10", "2026-12-10T10:00:00Z"),
      at("squat", "only", "2026-11-01", "2026-11-01T10:00:00Z"),
    ]);
    expect(picked.get("bench")).toBe("new");
    expect(picked.get("squat")).toBe("only");
  });

  it("breaks a tie on the same day by creation time, the later one winning", () => {
    const picked = latestLogPerExercise([
      at("bench", "morning", "2026-12-20", "2026-12-20T08:00:00Z"),
      at("bench", "evening", "2026-12-20", "2026-12-20T18:00:00Z"),
    ]);
    expect(picked.get("bench")).toBe("evening");
  });

  it("goes by the day the Log is dated, not when it was created (a backdated Log is older)", () => {
    const picked = latestLogPerExercise([
      at("bench", "yesterday", "2026-12-28", "2026-12-28T10:00:00Z"),
      at("bench", "backdated", "2026-12-01", "2026-12-29T10:00:00Z"),
    ]);
    expect(picked.get("bench")).toBe("yesterday");
  });

  it("gives the same answer whatever order the candidates arrive in", () => {
    const rows = [
      at("bench", "a", "2026-12-20", "2026-12-20T08:00:00Z"),
      at("bench", "b", "2026-12-20", "2026-12-20T18:00:00Z"),
      at("bench", "c", "2026-12-19", "2026-12-21T18:00:00Z"),
    ];
    expect(latestLogPerExercise([...rows].reverse()).get("bench")).toBe("b");
    expect(latestLogPerExercise(rows).get("bench")).toBe("b");
  });

  it("has no entry for an Exercise nobody has logged", () => {
    expect(latestLogPerExercise([]).size).toBe(0);
    expect(latestLogPerExercise([at("bench", "a", "2026-12-20", "2026-12-20T08:00:00Z")]).has("squat")).toBe(
      false,
    );
  });
});

describe("formatPrevious", () => {
  it("shows weight and reps", () => {
    expect(formatPrevious({ weight: 50, reps: 10 })).toBe("50 × 10");
    expect(formatPrevious({ weight: 52.5, reps: 8 })).toBe("52.5 × 8");
  });

  it("is a dash when there is nothing from last time", () => {
    expect(formatPrevious(undefined)).toBe("—");
  });
});
