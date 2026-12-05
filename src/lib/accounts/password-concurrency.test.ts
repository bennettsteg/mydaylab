import { describe, expect, it, vi } from "vitest";

import { verifyPassword } from "./password";

// Argon2 itself is stood in for, so the test can hold each verify open and count them.
const argon = vi.hoisted(() => ({ running: 0, finishers: [] as (() => void)[] }));
vi.mock("@node-rs/argon2", () => ({
  hash: async () => "unused",
  verify: () => {
    argon.running++;
    return new Promise<boolean>((resolve) =>
      argon.finishers.push(() => {
        argon.running--;
        resolve(true);
      }),
    );
  },
}));

const settle = () => new Promise((resolve) => setImmediate(resolve));

describe("a burst of password verifications", () => {
  it("never has more than 4 Argon2 verifies running, and completes them all", async () => {
    const results = Promise.all(Array.from({ length: 10 }, () => verifyPassword("hash", "guess")));
    let most = 0;
    let finished = 0;

    while (finished < 10) {
      await settle();
      most = Math.max(most, argon.running);
      argon.finishers[finished++]();
    }

    expect(most).toBe(4);
    expect(await results).toHaveLength(10);
  });
});
