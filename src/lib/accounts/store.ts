import { prisma } from "@/lib/db";

import { hashPassword } from "./password";

// Same id session.ts's getLocalUserId falls back to for the single-user app's one row.
// Not imported from session.ts directly: that module pulls in auth.ts/next-auth, which
// fails to resolve under plain Vitest (only server actions, not src/lib/ modules, import
// session.ts - see CLAUDE.md's Server Actions vs. Route Handlers section).
const LOCAL_USER_ID = "local-user";

export async function isBootstrapped(): Promise<boolean> {
  const existing = await prisma.user.findFirst({
    where: { username: { not: null } },
    select: { id: true },
  });
  return existing !== null;
}

export async function bootstrapOwner(username: string, password: string): Promise<void> {
  if (await isBootstrapped()) {
    throw new Error(
      "Bootstrap already completed: an owner account already exists. Use user:create to add another account.",
    );
  }

  const passwordHash = await hashPassword(password);
  // Same selection rule as session.ts's getLocalUserId and auth.ts's adapter, so this
  // attaches credentials to the row everything else already reads/writes, never a second one.
  const existing = await prisma.user.findFirst({
    orderBy: [{ accounts: { _count: "desc" } }, { id: "asc" }],
    select: { id: true },
  });

  await prisma.user.upsert({
    where: { id: existing?.id ?? LOCAL_USER_ID },
    update: { username, passwordHash },
    create: { id: LOCAL_USER_ID, username, passwordHash },
  });
}

export async function createAccount(username: string, password: string): Promise<void> {
  const passwordHash = await hashPassword(password);
  await prisma.user.create({ data: { username, passwordHash } });
}

export async function setPassword(username: string, password: string): Promise<void> {
  const passwordHash = await hashPassword(password);
  await prisma.user.update({
    where: { username },
    data: { passwordHash, sessionVersion: { increment: 1 } },
  });
}

export async function disableAccount(username: string): Promise<void> {
  await prisma.user.update({
    where: { username },
    data: { disabled: true, sessionVersion: { increment: 1 } },
  });
}

export async function enableAccount(username: string): Promise<void> {
  await prisma.user.update({
    where: { username },
    data: { disabled: false, sessionVersion: { increment: 1 } },
  });
}
