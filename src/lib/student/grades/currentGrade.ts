export interface GradeEntryPoints {
  pointsEarned: number;
  pointsPossible: number;
}

export interface GradeCategoryScoring {
  weight: number;
  entries: GradeEntryPoints[];
}

export function categoryScore(entries: GradeEntryPoints[]): number | null {
  let earned = 0;
  let possible = 0;
  for (const entry of entries) {
    earned += entry.pointsEarned;
    possible += entry.pointsPossible;
  }
  return possible > 0 ? (earned / possible) * 100 : null;
}

export type CurrentGrade =
  | { kind: "graded"; percent: number }
  | { kind: "nothing-graded" }
  | { kind: "zero-weight" };

export function currentGrade(categories: GradeCategoryScoring[]): CurrentGrade {
  let weighted = 0;
  let weights = 0;
  let anyGraded = false;
  for (const category of categories) {
    const score = categoryScore(category.entries);
    if (score === null) continue;
    anyGraded = true;
    weighted += category.weight * score;
    weights += category.weight;
  }
  if (!anyGraded) return { kind: "nothing-graded" };
  if (weights === 0) return { kind: "zero-weight" };
  return { kind: "graded", percent: weighted / weights };
}

export function weightTotal(categories: Array<{ weight: number }>): number {
  return categories.reduce((total, category) => total + category.weight, 0);
}
