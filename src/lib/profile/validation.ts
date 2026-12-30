import { parseTimeOfDay, type TimeOfDay } from "@/lib/time";

export interface ProfileInput {
  name: string | null;
  program: string | null;
  termLabel: string | null;
  timezone: string;
  morningReminderTime: string;
  lastChanceReminderTime: string;
  remindersEnabled: boolean;
}

export interface Profile {
  name: string | null;
  program: string | null;
  termLabel: string | null;
  timezone: string;
  morningReminderTime: TimeOfDay;
  lastChanceReminderTime: TimeOfDay;
  remindersEnabled: boolean;
}

export type ProfileParseResult = { ok: true; value: Profile } | { ok: false; error: string };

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
  const morningReminderTime = parseTimeOfDay(input.morningReminderTime);
  if (!morningReminderTime) {
    return { ok: false, error: "Enter the morning reminder time as HH:mm (00:00-23:59)." };
  }
  const lastChanceReminderTime = parseTimeOfDay(input.lastChanceReminderTime);
  if (!lastChanceReminderTime) {
    return { ok: false, error: "Enter the last-chance reminder time as HH:mm (00:00-23:59)." };
  }

  return {
    ok: true,
    value: {
      ...cleaned,
      timezone,
      morningReminderTime,
      lastChanceReminderTime,
      remindersEnabled: input.remindersEnabled,
    },
  };
}
