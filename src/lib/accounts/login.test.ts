import { beforeAll, describe, expect, it } from "vitest";

import { authenticate, type LoginDeps, type LoginRecord } from "./login";
import { hashPassword, verifyPassword } from "./password";

// The user lookup and the attempt limiter are replaced so these run without a database (as CI
// does); the Argon2 work is real. The same cases against the real database and Auth.js are in
// auth.integration.test.ts, and the limiter's own rules in rate-limit*.test.ts.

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

const IP = "203.0.113.7";

const admitAll: LoginDeps["limiter"] = { admit: async () => true, succeeded: async () => {} };

/** Runs one login attempt, recording every hash Argon2 was asked to verify against. */
async function attempt(
  record: LoginRecord | null,
  username: string,
  password: string,
  limiter = admitAll,
) {
  const verifiedHashes: string[] = [];
  const lookups: string[] = [];
  const result = await authenticate(username, password, IP, {
    findUser: async (name) => {
      lookups.push(name);
      return record;
    },
    verify: (hashed, candidate) => {
      verifiedHashes.push(hashed);
      return verifyPassword(hashed, candidate);
    },
    limiter,
  });
  return { result, verifiedHashes, lookups };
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

  it("refuses an attempt the limiter rejects before looking anything up or hashing", async () => {
    const asked: string[][] = [];
    const { result, verifiedHashes, lookups } = await attempt(owner, "owner", "correct horse", {
      ...admitAll,
      admit: async (ip, username) => {
        asked.push([ip, username]);
        return false;
      },
    });

    expect(result).toBeNull();
    expect(asked).toEqual([[IP, "owner"]]);
    expect(lookups).toEqual([]);
    expect(verifiedHashes).toEqual([]);
  });

  it("reports a successful login to the limiter, and a failed one not", async () => {
    const successes: string[][] = [];
    const limiter = {
      ...admitAll,
      succeeded: async (ip: string, username: string) => {
        successes.push([ip, username]);
      },
    };

    await attempt(owner, "owner", "wrong horse", limiter);
    await attempt({ ...owner, disabled: true }, "owner", "correct horse", limiter);
    expect(successes).toEqual([]);

    await attempt(owner, "owner", "correct horse", limiter);
    expect(successes).toEqual([[IP, "owner"]]);
  });

  it("denies the login, without hashing, when the limiter's storage is unavailable", async () => {
    const verifiedHashes: string[] = [];
    const unavailable = () => Promise.reject(new Error("database unreachable"));

    const login = authenticate("owner", "correct horse", IP, {
      findUser: async () => owner,
      verify: async (hashed) => {
        verifiedHashes.push(hashed);
        return true;
      },
      limiter: { admit: unavailable, succeeded: unavailable },
    });

    await expect(login).rejects.toThrow("database unreachable");
    expect(verifiedHashes).toEqual([]);
  });
});
