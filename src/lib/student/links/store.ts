import { prisma } from "@/lib/db";
import type { Id } from "@/lib/ids";

export interface LinkInput {
  name: string;
  url: string;
}

function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export async function createLink(userId: string, input: LinkInput): Promise<void> {
  await prisma.link.create({
    data: { userId, name: input.name.trim(), url: normalizeUrl(input.url) },
  });
}

export async function deleteLink(userId: string, id: Id): Promise<boolean> {
  const { count } = await prisma.link.deleteMany({ where: { id, userId } });
  return count > 0;
}
