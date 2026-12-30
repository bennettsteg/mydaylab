import { prisma } from "@/lib/db";

import { verifyPassword } from "./password";
import { loginLimiter, type LoginLimiter } from "./rateLimit";

const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$8k5GEgLkk+RX1v/47UnxsQ$6c4M9nFPPuFoyYNF10KGQIGy7DhjQ8tjpax0x2I7odo";

export interface LoginRecord {
  id: string;
  name: string | null;
  passwordHash: string | null;
  sessionVersion: number;
  disabled: boolean;
}

export interface LoginUser {
  id: string;
  name: string;
  sessionVersion: number;
}

export interface LoginDeps {
  findUser: (username: string) => Promise<LoginRecord | null>;
  verify: (hashed: string, password: string) => Promise<boolean>;
  limiter: LoginLimiter;
}

const defaultDeps: LoginDeps = {
  findUser: (username) =>
    prisma.user.findUnique({
      where: { username },
      select: { id: true, name: true, passwordHash: true, sessionVersion: true, disabled: true },
    }),
  verify: verifyPassword,
  limiter: loginLimiter,
};

function verifyAgainstAccountOrDummy(
  user: LoginRecord | null,
  password: string,
  verify: LoginDeps["verify"],
): Promise<boolean> {
  return verify(user?.passwordHash ?? DUMMY_PASSWORD_HASH, password);
}

export async function authenticate(
  username: string,
  password: string,
  rateLimitKey: string,
  deps: LoginDeps = defaultDeps,
): Promise<LoginUser | null> {
  if (!(await deps.limiter.admitAndRecordFailure(rateLimitKey, username))) return null;

  const user = await deps.findUser(username);
  const passwordMatches = await verifyAgainstAccountOrDummy(user, password, deps.verify);
  if (!user?.passwordHash || !passwordMatches || user.disabled) return null;

  await deps.limiter.forgiveFailures(rateLimitKey, username);

  return { id: user.id, name: user.name ?? username, sessionVersion: user.sessionVersion };
}
