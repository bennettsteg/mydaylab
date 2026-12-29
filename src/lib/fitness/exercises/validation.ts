/**
 * Pure validation of Exercise input, shared by the server actions. An Exercise is a name, an
 * optional muscle group or note, and the unit its weights are measured in (kg unless chosen).
 * Input comes from the client, so anything may arrive whatever the TypeScript types say.
 */

/** The units an Exercise can be measured in; the same values as the `ExerciseUnit` enum. */
export const EXERCISE_UNITS = ["KG", "LB"] as const;
export type ExerciseUnit = (typeof EXERCISE_UNITS)[number];

export const DEFAULT_EXERCISE_UNIT: ExerciseUnit = "KG";
export const EXERCISE_NAME_MAX = 80;
export const EXERCISE_NOTE_MAX = 200;

export interface ExerciseInput {
  name: string;
  /** A muscle group or any short note. */
  note?: string | null;
  /** Defaults to kg when left out. */
  unit?: ExerciseUnit;
}

export interface ParsedExercise {
  name: string;
  note: string | null;
  unit: ExerciseUnit;
}

export type ParseExerciseResult = { ok: true; value: ParsedExercise } | { ok: false; error: string };

export function parseExerciseInput(input: ExerciseInput): ParseExerciseResult {
  if (typeof input !== "object" || input === null) {
    return { ok: false, error: "Enter an exercise name." };
  }
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) return { ok: false, error: "Enter an exercise name." };
  if (name.length > EXERCISE_NAME_MAX) {
    return { ok: false, error: `Keep the name to ${EXERCISE_NAME_MAX} characters or fewer.` };
  }

  const rawNote = input.note ?? "";
  if (typeof rawNote !== "string") {
    return { ok: false, error: "Enter the note as text." };
  }
  const note = rawNote.trim();
  if (note.length > EXERCISE_NOTE_MAX) {
    return { ok: false, error: `Keep the note to ${EXERCISE_NOTE_MAX} characters or fewer.` };
  }

  const unit = input.unit === undefined ? DEFAULT_EXERCISE_UNIT : input.unit;
  if (!EXERCISE_UNITS.includes(unit)) return { ok: false, error: "Choose kg or lb." };

  return { ok: true, value: { name, note: note === "" ? null : note, unit } };
}

/** What an Exercise that isn't the account's (or is gone) is answered with. */
export const EXERCISE_NOT_FOUND_MESSAGE = "That exercise no longer exists.";

/** What deleting an Exercise with logged Sets is refused with; it offers Archive instead. */
export const EXERCISE_HAS_SETS_MESSAGE =
  "This exercise has logged sets, so it can't be deleted. Archive it instead to keep your history.";

/** Why the unit of an Exercise with logged Sets can't change. */
export const EXERCISE_UNIT_LOCKED_MESSAGE =
  "The unit is locked because this exercise has logged sets. Create a separate exercise to use the other unit.";

/** "kg" or "lb", for display. */
export function unitLabel(unit: ExerciseUnit): string {
  return unit === "KG" ? "kg" : "lb";
}
