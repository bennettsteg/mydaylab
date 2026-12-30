import { prisma } from "@/lib/db";

import { hashPassword } from "./password";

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
  const existing = await prisma.user.findFirst({
    orderBy: [{ courses: { _count: "desc" } }, { links: { _count: "desc" } }, { id: "asc" }],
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
    data: {
      passwordHash,
      sessionVersion: { increment: 1 },
      pushSubscriptions: { deleteMany: {} },
    },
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
