import { beforeAll, describe, expect, it } from "vitest";

import { authenticate, type LoginDeps, type LoginRecord } from "./login";
import { hashPassword, verifyPassword } from "./password";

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

const admitAll: LoginDeps["limiter"] = {
  admitAndRecordFailure: async () => true,
  forgiveFailures: async () => {},
};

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
      admitAndRecordFailure: async (ip, username) => {
        asked.push([ip, username]);
        return false;
      },
    });

    expect(result).toBeNull();
    expect(asked).toEqual([[IP, "owner"]]);
    expect(lookups).toEqual([]);
    expect(verifiedHashes).toEqual([]);
  });

  it("has the limiter forgive a successful login's failures, and a failed one's not", async () => {
    const forgiven: string[][] = [];
    const limiter = {
      ...admitAll,
      forgiveFailures: async (ip: string, username: string) => {
        forgiven.push([ip, username]);
      },
    };

    await attempt(owner, "owner", "wrong horse", limiter);
    await attempt({ ...owner, disabled: true }, "owner", "correct horse", limiter);
    expect(forgiven).toEqual([]);

    await attempt(owner, "owner", "correct horse", limiter);
    expect(forgiven).toEqual([[IP, "owner"]]);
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
      limiter: { admitAndRecordFailure: unavailable, forgiveFailures: unavailable },
    });

    await expect(login).rejects.toThrow("database unreachable");
    expect(verifiedHashes).toEqual([]);
  });
});
