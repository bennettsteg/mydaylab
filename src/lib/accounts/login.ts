import { prisma } from "@/lib/db";

import { verifyPassword } from "./password";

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
}

const defaultDeps: LoginDeps = {
  findUser: (username) =>
    prisma.user.findUnique({
      where: { username },
      select: { id: true, name: true, passwordHash: true, sessionVersion: true, disabled: true },
    }),
  verify: verifyPassword,
};

/**
 * The identity for a correct username and password, otherwise null. Every attempt costs exactly
 * one Argon2 verify, so neither the answer nor its timing says whether the username exists.
 */
export async function authenticate(
  username: string,
  password: string,
  deps: LoginDeps = defaultDeps,
): Promise<LoginUser | null> {
  const user = await deps.findUser(username);
  const passwordMatches = await deps.verify(user?.passwordHash ?? DUMMY_PASSWORD_HASH, password);
  if (!user?.passwordHash || !passwordMatches || user.disabled) return null;

  return { id: user.id, name: user.name ?? username, sessionVersion: user.sessionVersion };
}
