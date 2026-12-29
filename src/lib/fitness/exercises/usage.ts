/**
 * Which of an account's Exercises have logged Sets. Two rules hang on it: the unit is locked, and
 * the Exercise can't be deleted (only archived), once it has any.
 *
 * Sets are added with Workout Logging (issue #49), so until then no Exercise has any and this
 * answers an empty set. That ticket makes it query the Sets (through their Workout Log's owner, as
 * Sets carry no `userId`) and re-proves both rules end to end. Keep the signature: the store and
 * its tests only go through it.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the final signature, before Sets exist
export async function exerciseIdsWithSets(_userId: string, _ids: string[]): Promise<Set<string>> {
  return new Set();
}
