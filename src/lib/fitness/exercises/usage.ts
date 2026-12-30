import { prisma } from "@/lib/db";

export async function exerciseIdsWithSets(userId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const sets = await prisma.fitnessSet.findMany({
    where: { exerciseId: { in: ids }, log: { userId } },
    select: { exerciseId: true },
    distinct: ["exerciseId"],
  });
  return new Set(sets.map((set) => set.exerciseId));
}
