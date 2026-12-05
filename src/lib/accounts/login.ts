import { prisma } from "@/lib/db";

import { verifyPassword } from "./password";
import { loginLimiter, type LoginLimiter } from "./rateLimit";

/**
 * An Argon2id hash of a random password that was thrown away, with the same cost parameters as
 * password.ts (login.test.ts fails if they drift apart). A username that matches no account is
 * verified against this, so it takes as long to reject as a wrong password does.
 */
const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$8k5GEgLkk+RX1v/47UnxsQ$6c4M9nFPPuFoyYNF10KGQIGy7DhjQ8tjpax0x2I7odo";

/** What a login attempt reads about an account. */
export interface LoginRecord {
  id: string;
  name: string | null;
  passwordHash: string | null;
  sessionVersion: number;
  disabled: boolean;
}

/** The signed-in identity that goes into the session token. */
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

/**
 * The identity for a correct username and password, otherwise null.
 *
 * The limiter is asked first, and an attempt it refuses is answered without a lookup or any
 * hashing. Every attempt it admits costs exactly one Argon2 verify, so neither the answer nor
 * its timing says whether the username exists. `ip` is whom to count the attempt against.
 */
export async function authenticate(
  username: string,
  password: string,
  ip: string,
  deps: LoginDeps = defaultDeps,
): Promise<LoginUser | null> {
  if (!(await deps.limiter.admit(ip, username))) return null;

  const user = await deps.findUser(username);
  const passwordMatches = await deps.verify(user?.passwordHash ?? DUMMY_PASSWORD_HASH, password);
  if (!user?.passwordHash || !passwordMatches || user.disabled) return null;

  await deps.limiter.succeeded(ip, username);

  return { id: user.id, name: user.name ?? username, sessionVersion: user.sessionVersion };
}
