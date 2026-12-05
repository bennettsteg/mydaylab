import { prisma } from "@/lib/db";

import { hashPassword } from "./password";

// The id of the row the app created for itself before it required a login; the owner account
// keeps it on a fresh database.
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
  // Prefer the row with a linked Microsoft Account, then break ties by id: the rule the app
  // used to pick its one user before logins, so existing data stays with the owner.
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
