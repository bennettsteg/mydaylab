export const WORKOUT_NOT_FOUND = { ok: false, error: "That workout no longer exists." } as const;

export const HAS_TICKED_SETS = { sets: { some: {} } } as const;

export const NO_TICKED_SETS = { sets: { none: {} } } as const;
