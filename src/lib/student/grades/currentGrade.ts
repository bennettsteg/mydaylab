export interface GradeEntryPoints {
  pointsEarned: number;
  pointsPossible: number;
}

export interface GradeCategoryScoring {
  weight: number;
  entries: GradeEntryPoints[];
}

export function categoryScore(entries: GradeEntryPoints[]): number | null {
  if (entries.length === 0) return null;
  let earned = 0;
  let possible = 0;
  for (const entry of entries) {
    earned += entry.pointsEarned;
    possible += entry.pointsPossible;
  }
  return possible > 0 ? (earned / possible) * 100 : null;
}

export function currentGrade(categories: GradeCategoryScoring[]): number | null {
  let weighted = 0;
  let weights = 0;
  for (const category of categories) {
    const score = categoryScore(category.entries);
    if (score === null) continue;
    weighted += category.weight * score;
    weights += category.weight;
  }
  return weights > 0 ? weighted / weights : null;
}

export function weightTotal(categories: Array<{ weight: number }>): number {
  return categories.reduce((total, category) => total + category.weight, 0);
}
