import { hash, verify } from "@node-rs/argon2";

import { processSemaphore } from "./semaphore";

// Sized for a 512MB memory budget (issue #20): 64 MiB per hash, 3 passes, 4 lanes.
// Algorithm defaults to Argon2id (not set explicitly: @node-rs/argon2's `Algorithm` is an
// ambient const enum, which `isolatedModules` can't import as a value).
const ARGON2_OPTIONS = {
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
};

// Each verify holds its 64 MiB while it runs, so a burst of logins is capped at 4 at a time
// across the process (256 MiB); the rest wait their turn.
const MAX_CONCURRENT_VERIFIES = 4;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export function verifyPassword(hashed: string, password: string): Promise<boolean> {
  return processSemaphore("argon2-verify", MAX_CONCURRENT_VERIFIES)(() =>
    verify(hashed, password, ARGON2_OPTIONS),
  );
}
