"use server";

import { revalidatePath } from "next/cache";

import { prisma } from "@/lib/db";
import { isId } from "@/lib/ids";
import { requireUserId } from "@/lib/session";

function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export interface LinkInput {
  name: string;
  url: string;
}

export type LinkActionResult = { ok: true } | { ok: false; error: string };

// Another account's Link gets the same answer as one that was never there.
const NOT_FOUND: LinkActionResult = { ok: false, error: "That link no longer exists." };

export async function createLink(input: LinkInput) {
  const userId = await requireUserId();

  await prisma.link.create({
    data: {
      userId,
      name: input.name.trim(),
      url: normalizeUrl(input.url),
    },
  });

  revalidatePath("/links");
}

export async function deleteLink(id: string): Promise<LinkActionResult> {
  const userId = await requireUserId();
  if (!isId(id)) return NOT_FOUND;

  const { count } = await prisma.link.deleteMany({ where: { id, userId } });
  if (count === 0) return NOT_FOUND;

  revalidatePath("/links");
  return { ok: true };
}
