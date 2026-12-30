export const MAX_WEIGHT = 2000;
export const WEIGHT_DECIMALS = 2;
export const MAX_REPS = 999;
export const MAX_SETS_PER_EXERCISE = 100;
export const MAX_SET_POSITION = MAX_SETS_PER_EXERCISE - 1;
export const MIN_LOG_YEAR = 2000;

export interface SetInput {
  weight: string | number;
  reps: string | number;
  position: number;
}

export interface ParsedSet {
  weight: number;
  reps: number;
  position: number;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const isBlank = (value: unknown) =>
  value === undefined || value === null || (typeof value === "string" && value.trim() === "");

const NUMBER_TEXT = /^-?(\d+\.?\d*|\.\d+)$/;

function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const text = value.trim().replace(",", ".");
  return NUMBER_TEXT.test(text) ? Number(text) : null;
}

function parseWeight(raw: unknown): Parsed<number> {
  if (isBlank(raw)) return { ok: false, error: "Enter a weight." };
  const weight = toNumber(raw);
  if (weight === null) return { ok: false, error: "Enter the weight as a number, like 52.5." };
  if (weight <= 0) return { ok: false, error: "The weight must be more than 0." };
  if (weight > MAX_WEIGHT) return { ok: false, error: `The weight can't be more than ${MAX_WEIGHT}.` };
  const scaled = weight * 10 ** WEIGHT_DECIMALS;
  if (Math.abs(scaled - Math.round(scaled)) > 1e-6) {
    return { ok: false, error: `Use at most ${WEIGHT_DECIMALS} decimal places for the weight.` };
  }
  return { ok: true, value: weight };
}

function parseReps(raw: unknown): Parsed<number> {
  if (isBlank(raw)) return { ok: false, error: "Enter the number of reps." };
  const reps = toNumber(raw);
  if (reps === null || !Number.isInteger(reps)) {
    return { ok: false, error: "Reps must be a whole number." };
  }
  if (reps < 1) return { ok: false, error: "Reps must be at least 1." };
  if (reps > MAX_REPS) return { ok: false, error: `Reps can't be more than ${MAX_REPS}.` };
  return { ok: true, value: reps };
}

export function parseSetInput(input: SetInput): Parsed<ParsedSet> {
  if (typeof input !== "object" || input === null) {
    return { ok: false, error: "Enter a weight and the number of reps." };
  }
  const weight = parseWeight(input.weight);
  if (!weight.ok) return weight;
  const reps = parseReps(input.reps);
  if (!reps.ok) return reps;

  const position = input.position;
  if (!Number.isInteger(position) || position < 0 || position > MAX_SET_POSITION) {
    return { ok: false, error: "That set row is out of range." };
  }
  return { ok: true, value: { weight: weight.value, reps: reps.value, position } };
}

export function parseLogDate(raw: unknown, today: string): Parsed<string> {
  if (isBlank(raw)) return { ok: true, value: today };
  const invalid = { ok: false, error: "Choose a valid date." } as const;
  if (typeof raw !== "string") return invalid;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return invalid;
  const [year, month, day] = match.slice(1).map(Number);
  const real = new Date(Date.UTC(year, month - 1, day));
  if (
    real.getUTCFullYear() !== year ||
    real.getUTCMonth() !== month - 1 ||
    real.getUTCDate() !== day
  ) {
    return invalid;
  }
  if (year < MIN_LOG_YEAR) {
    return { ok: false, error: `Choose a date from the year ${MIN_LOG_YEAR} on.` };
  }
  if (raw > today) return { ok: false, error: "Choose today or an earlier day." };
  return { ok: true, value: raw };
}
