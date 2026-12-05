import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// Viewing the dashboard does not require signing in yet. When there's no session, we fall back
// to the one local User row that holds all of this person's data — creating it on first visit if
// it doesn't exist yet. This is the same row `cli/account.ts`'s first `user:create` puts the
// owner's credentials on, so data entered before signing in is never orphaned.
const LOCAL_USER_ID = "local-user";

// Prefer the user that already has a linked Microsoft Account (the real one) and break
// ties by id, so this is deterministic if an older DB still holds extra rows (e.g. the
// former dev@localhost bypass user). Creation uses a fixed id via upsert so two
// concurrent first requests can't each insert their own row.
async function getLocalUserId(): Promise<string> {
  const existing = await prisma.user.findFirst({
    orderBy: [{ accounts: { _count: "desc" } }, { id: "asc" }],
    select: { id: true },
  });
  if (existing) return existing.id;

  const user = await prisma.user.upsert({
    where: { id: LOCAL_USER_ID },
    update: {},
    create: { id: LOCAL_USER_ID },
  });
  return user.id;
}

/**
 * Resolves the current user id. Always succeeds: a signed-in session wins if present,
 * otherwise this is the local user.
 */
export async function resolveUserId(): Promise<string> {
  const session = await auth();
  if (session?.user?.id) return session.user.id;

  return getLocalUserId();
}

/** Alias for resolveUserId, used in (dashboard) pages. Kept for naming clarity at call sites. */
export async function requireUserId(): Promise<string> {
  return resolveUserId();
}
