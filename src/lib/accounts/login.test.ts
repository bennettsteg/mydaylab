import { beforeAll, describe, expect, it } from "vitest";

import { authenticate, type LoginRecord } from "./login";
import { hashPassword, verifyPassword } from "./password";

// The user lookup is replaced so these run without a database (as CI does); the Argon2 work is
// real. The same cases against the real database and Auth.js are in auth.integration.test.ts.

let owner: LoginRecord;

beforeAll(async () => {
  owner = {
    id: "owner-id",
    name: null,
    passwordHash: await hashPassword("correct horse"),
    sessionVersion: 3,
    disabled: false,
  };
});

/** Runs one login attempt, recording every hash Argon2 was asked to verify against. */
async function attempt(record: LoginRecord | null, username: string, password: string) {
  const verifiedHashes: string[] = [];
  const result = await authenticate(username, password, {
    findUser: async () => record,
    verify: (hashed, candidate) => {
      verifiedHashes.push(hashed);
      return verifyPassword(hashed, candidate);
    },
  });
  return { result, verifiedHashes };
}

/** "$argon2id$v=19$m=...,t=...,p=..." without the salt and digest. */
const parametersOf = (hashed: string) => hashed.split("$").slice(0, 4).join("$");

describe("authenticate", () => {
  it("accepts the right password and returns the user's current sessionVersion", async () => {
    const { result } = await attempt(owner, "owner", "correct horse");

    expect(result).toEqual({ id: "owner-id", name: "owner", sessionVersion: 3 });
  });

  it("rejects a wrong password after one Argon2 verify against the user's hash", async () => {
    const { result, verifiedHashes } = await attempt(owner, "owner", "wrong horse");

    expect(result).toBeNull();
    expect(verifiedHashes).toEqual([owner.passwordHash]);
  });

  it("rejects an unknown username the same way, still doing one Argon2 verify of equal cost", async () => {
    const { result, verifiedHashes } = await attempt(null, "nobody", "correct horse");

    expect(result).toBeNull();
    expect(verifiedHashes).toHaveLength(1);
    // Same algorithm and cost parameters as a real stored hash, so the verify takes as long.
    expect(parametersOf(verifiedHashes[0])).toBe(parametersOf(owner.passwordHash!));
  });

  it("rejects a disabled account with the right password the same way as a wrong password", async () => {
    const disabled = { ...owner, disabled: true };
    const { result, verifiedHashes } = await attempt(disabled, "owner", "correct horse");

    expect(result).toBeNull();
    expect(verifiedHashes).toEqual([owner.passwordHash]);
  });
});
