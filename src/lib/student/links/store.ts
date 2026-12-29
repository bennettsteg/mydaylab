import { prisma } from "@/lib/db";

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

/** Whether this account had that Link, and so whether anything was deleted. */
export async function deleteLink(userId: string, id: string): Promise<boolean> {
  const { count } = await prisma.link.deleteMany({ where: { id, userId } });
  return count > 0;
}
