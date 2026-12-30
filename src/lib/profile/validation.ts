export interface ProfileInput {
  name: string | null;
  program: string | null;
  termLabel: string | null;
  timezone: string;
  morningReminderTime: string;
  lastChanceReminderTime: string;
  remindersEnabled: boolean;
}

export type ProfileParseResult = { ok: true; value: ProfileInput } | { ok: false; error: string };

export const DEFAULT_TIMEZONE = "America/Chicago";

const MAX_TEXT_LENGTH = 100;

const isUtcOffset = (name: string) => /^[+-]/.test(name);

export function isValidTimeZone(value: string): boolean {
  const name = value.trim();
  if (name === "" || isUtcOffset(name)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

export function isValidTimeOfDay(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function cleanText(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

const TEXT_FIELDS = [
  ["name", "Name"],
  ["program", "Program"],
  ["termLabel", "Term"],
] as const;

export function parseProfileInput(input: ProfileInput): ProfileParseResult {
  const cleaned = {
    name: cleanText(input.name),
    program: cleanText(input.program),
    termLabel: cleanText(input.termLabel),
  };

  for (const [key, label] of TEXT_FIELDS) {
    if ((cleaned[key]?.length ?? 0) > MAX_TEXT_LENGTH) {
      return { ok: false, error: `${label} must be ${MAX_TEXT_LENGTH} characters or fewer.` };
    }
  }

  const timezone = input.timezone.trim();
  if (!isValidTimeZone(timezone)) {
    return { ok: false, error: "Choose a valid timezone." };
  }
  if (!isValidTimeOfDay(input.morningReminderTime)) {
    return { ok: false, error: "Enter the morning reminder time as HH:mm (00:00-23:59)." };
  }
  if (!isValidTimeOfDay(input.lastChanceReminderTime)) {
    return { ok: false, error: "Enter the last-chance reminder time as HH:mm (00:00-23:59)." };
  }

  return {
    ok: true,
    value: {
      ...cleaned,
      timezone,
      morningReminderTime: input.morningReminderTime,
      lastChanceReminderTime: input.lastChanceReminderTime,
      remindersEnabled: input.remindersEnabled,
    },
  };
}
