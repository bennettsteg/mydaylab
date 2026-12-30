import { hash, verify } from "@node-rs/argon2";

import { processSemaphore } from "./semaphore";

// Sized for a 512MB memory budget (issue #20): 64 MiB per hash, 3 passes, 4 lanes.
// Algorithm defaults to Argon2id (not set explicitly: @node-rs/argon2's `Algorithm` is an
// ambient const enum, which `isolatedModules` can't import as a value).
const KIB_PER_MIB = 1024;

const ARGON2_OPTIONS = {
  memoryCost: 64 * KIB_PER_MIB,
  timeCost: 3,
  parallelism: 4,
};

const CONCURRENT_VERIFY_MEMORY_BUDGET_KIB = 256 * KIB_PER_MIB;
const MAX_CONCURRENT_VERIFIES = CONCURRENT_VERIFY_MEMORY_BUDGET_KIB / ARGON2_OPTIONS.memoryCost;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export function verifyPassword(hashed: string, password: string): Promise<boolean> {
  return processSemaphore("argon2-verify", MAX_CONCURRENT_VERIFIES)(() =>
    verify(hashed, password, ARGON2_OPTIONS),
  );
}
