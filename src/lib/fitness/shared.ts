export const WORKOUT_NOT_FOUND = { ok: false, error: "That workout no longer exists." } as const;

export const dateOnly = (value: Date) => value.toISOString().slice(0, 10);

export const storedDate = (day: string) => new Date(`${day}T00:00:00Z`);
