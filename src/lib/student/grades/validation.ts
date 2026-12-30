import { type Id, isId } from "@/lib/ids";
import { type LocalDate, parseLocalDate } from "@/lib/time";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export interface CategoryInput {
  name: string;
  weight: number;
}

export interface EntryInput {
  name: string;
  categoryId: string;
  pointsEarned: number;
  pointsPossible: number;
  date?: string | null;
}

export interface ParsedEntry {
  name: string;
  categoryId: Id;
  pointsEarned: number;
  pointsPossible: number;
  date: LocalDate | null;
}

export function parseCategoryInput(input: CategoryInput): Parsed<CategoryInput> {
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Enter a category name." };
  if (!Number.isFinite(input.weight) || input.weight < 0 || input.weight > 100) {
    return { ok: false, error: "Weight must be between 0 and 100." };
  }
  return { ok: true, value: { name, weight: input.weight } };
}

export function parseEntryInput(input: EntryInput): Parsed<ParsedEntry> {
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Enter an entry name." };
  if (!isId(input.categoryId)) return { ok: false, error: "Choose a category." };
  if (!Number.isFinite(input.pointsEarned) || input.pointsEarned < 0) {
    return { ok: false, error: "Points earned must be 0 or more." };
  }
  if (!Number.isFinite(input.pointsPossible) || input.pointsPossible <= 0) {
    return { ok: false, error: "Points possible must be greater than 0." };
  }
  const date = input.date ? parseLocalDate(input.date) : null;
  if (input.date && !date) return { ok: false, error: "Enter a valid date." };
  return {
    ok: true,
    value: {
      name,
      categoryId: input.categoryId,
      pointsEarned: input.pointsEarned,
      pointsPossible: input.pointsPossible,
      date,
    },
  };
}
