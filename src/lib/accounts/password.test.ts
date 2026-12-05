import { describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "./password";

describe("password hashing", () => {
  it("verifies the hash against the original password, and rejects a wrong one", async () => {
    const hashed = await hashPassword("correct horse battery staple");

    expect(await verifyPassword(hashed, "correct horse battery staple")).toBe(true);
    expect(await verifyPassword(hashed, "wrong password")).toBe(false);
  });

  it("salts each hash, so hashing the same password twice produces different hashes", async () => {
    const first = await hashPassword("same password");
    const second = await hashPassword("same password");

    expect(first).not.toBe(second);
  });
});
