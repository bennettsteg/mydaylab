/** The Exercises whose name or note contains `query` (any case); a blank query keeps them all. */
export function filterExercises<T extends { name: string; note: string | null }>(
  exercises: T[],
  query: string,
): T[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return exercises;
  return exercises.filter(
    (exercise) =>
      exercise.name.toLowerCase().includes(needle) ||
      (exercise.note ?? "").toLowerCase().includes(needle),
  );
}
