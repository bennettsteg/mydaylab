import { prisma } from "@/lib/db";

/**
 * Which of an account's Exercises have logged Sets. Two rules hang on it: the unit is locked, and
 * the Exercise can't be deleted (only archived), once it has any.
 *
 * Sets carry no `userId`, so ownership is the Set's Workout Log's owner. An id that isn't the
 * account's therefore never appears in the answer.
 */
export async function exerciseIdsWithSets(userId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const sets = await prisma.fitnessSet.findMany({
    where: { exerciseId: { in: ids }, log: { userId } },
    select: { exerciseId: true },
    distinct: ["exerciseId"],
  });
  return new Set(sets.map((set) => set.exerciseId));
}
