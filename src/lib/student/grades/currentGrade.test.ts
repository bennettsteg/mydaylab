import { describe, expect, it } from "vitest";

import { categoryScore, currentGrade, weightTotal } from "./currentGrade";

function percentOf(categories: Parameters<typeof currentGrade>[0]) {
  const result = currentGrade(categories);
  if (result.kind !== "graded") throw new Error(`expected a grade, got ${result.kind}`);
  return result.percent;
}

function category(weight: number, entries: Array<[earned: number, possible: number]>) {
  return {
    weight,
    entries: entries.map(([pointsEarned, pointsPossible]) => ({ pointsEarned, pointsPossible })),
  };
}

describe("categoryScore", () => {
  it("is total earned over total possible, so larger entries count for more", () => {
    expect(categoryScore(category(1, [[10, 10], [90, 100]]).entries)).toBeCloseTo(
      (100 / 110) * 100,
      10,
    );
  });

  it("is null for a Category with no entries", () => {
    expect(categoryScore([])).toBeNull();
  });

  it("handles fractional points", () => {
    expect(
      categoryScore([
        { pointsEarned: 7.5, pointsPossible: 10 },
        { pointsEarned: 2.25, pointsPossible: 5 },
      ]),
    ).toBeCloseTo(((7.5 + 2.25) / (10 + 5)) * 100, 10);
  });
});

describe("currentGrade", () => {
  it("is the weighted average of Category scores when weights total 100", () => {
    const grade = percentOf([
      category(40, [[80, 100]]),
      category(30, [[45, 50]]),
      category(20, [[10, 10]]),
      category(10, [[0, 5]]),
    ]);
    expect(grade).toBeCloseTo((40 * 80 + 30 * 90 + 20 * 100 + 10 * 0) / 100, 10);
  });

  it("says nothing is graded when there are no Categories", () => {
    expect(currentGrade([])).toEqual({ kind: "nothing-graded" });
  });

  it("says nothing is graded when no Category has an entry", () => {
    expect(currentGrade([category(60, []), category(40, [])])).toEqual({ kind: "nothing-graded" });
  });

  it("says nothing is graded when the entries total no possible points", () => {
    expect(currentGrade([category(60, [[0, 0]])])).toEqual({ kind: "nothing-graded" });
  });

  it("ignores Categories without entries and rescales the remaining weights to 100", () => {
    const grade = percentOf([
      category(40, []),
      category(30, [[80, 100]]),
      category(10, [[100, 100]]),
    ]);
    expect(grade).toBeCloseTo((30 * 80 + 10 * 100) / (30 + 10), 10);
  });

  it("is that Category's score when it is the only one with entries, whatever its weight", () => {
    expect(percentOf([category(25, [[18, 20]]), category(75, [])])).toBeCloseTo(
      (18 / 20) * 100,
      10,
    );
  });

  it("rescales weights that do not total 100", () => {
    expect(percentOf([category(30, [[10, 10]]), category(30, [[5, 10]])])).toBeCloseTo(
      (30 * 100 + 30 * 50) / (30 + 30),
      10,
    );
    expect(percentOf([category(100, [[10, 10]]), category(50, [[4, 10]])])).toBeCloseTo(
      (100 * 100 + 50 * 40) / (100 + 50),
      10,
    );
  });

  it("handles fractional points and fractional weights", () => {
    const grade = percentOf([
      category(33.3, [
        [7.5, 10],
        [2.25, 5],
      ]),
      category(66.7, [[19.5, 20]]),
    ]);
    const quizzes = ((7.5 + 2.25) / (10 + 5)) * 100;
    const finalExam = (19.5 / 20) * 100;
    expect(grade).toBeCloseTo((33.3 * quizzes + 66.7 * finalExam) / (33.3 + 66.7), 10);
  });

  it("can exceed 100 with extra credit", () => {
    expect(percentOf([category(100, [[110, 100]])])).toBeCloseTo(110, 10);
  });

  it("tells zero weight apart from nothing graded when every graded Category has zero weight", () => {
    expect(currentGrade([category(0, [[9, 10]]), category(50, [])])).toEqual({ kind: "zero-weight" });
  });
});

describe("weightTotal", () => {
  it("sums Category weights, decimals included", () => {
    expect(weightTotal([{ weight: 40 }, { weight: 30.5 }, { weight: 29.5 }])).toBeCloseTo(100, 10);
  });

  it("is 0 for no Categories", () => {
    expect(weightTotal([])).toBe(0);
  });
});
