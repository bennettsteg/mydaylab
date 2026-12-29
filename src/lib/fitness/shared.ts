/**
 * What the Fitness stores share. Fitness-only: nothing here knows about the Student Sub-app.
 */

/** Another account's Workout gets the same answer as one that was never there. */
export const WORKOUT_NOT_FOUND = { ok: false, error: "That workout no longer exists." } as const;

/** A stored day read back as "YYYY-MM-DD". */
export const dateOnly = (value: Date) => value.toISOString().slice(0, 10);

/** Stored dates are plain days, kept at midnight UTC so they read back as the same day. */
export const storedDate = (day: string) => new Date(`${day}T00:00:00Z`);
