import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// A sweep, in the spirit of session.test.ts: a new Fitness read or write that no two-account
// isolation test mentions fails here, so "another account's ids answer as nonexistent" can't be
// forgotten for the next feature. It checks that a name is mentioned, not that the test is any
// good; read the isolation tests themselves (src/lib/fitness/*/isolation.integration.test.ts).
//
// Covered: every exported function of a Fitness `store.ts` and of `exercises/usage.ts`, every
// Fitness server action, and every Fitness page that reads data.

const SRC = path.resolve(__dirname, "../..");

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const rel = (file: string) => path.relative(SRC, file).split(path.sep).join("/");
const read = (file: string) => readFileSync(file, "utf8");

const isolationTexts = walk(path.join(SRC, "lib/fitness"))
  .filter((file) => file.endsWith("isolation.integration.test.ts"))
  .map(read);
const isolationText = isolationTexts.join("\n");

const exportedFunctions = (source: string) =>
  [...source.matchAll(/^export (?:async )?function (\w+)/gm)].map((m) => m[1]);

const libFiles = walk(path.join(SRC, "lib/fitness")).filter(
  (file) => rel(file).endsWith("/store.ts") || rel(file).endsWith("exercises/usage.ts"),
);
const actionFiles = walk(path.join(SRC, "server-actions/fitness")).filter((file) =>
  file.endsWith(".ts"),
);
// Settings is the shared Settings UI mounted in the Fitness shell; its isolation is the push test's.
const pages = walk(path.join(SRC, "app/fitness"))
  .map(rel)
  .filter((file) => file.endsWith("/page.tsx") && !file.startsWith("app/fitness/settings/"));

describe("Fitness isolation coverage", () => {
  it("finds what it sweeps", () => {
    expect(isolationTexts.length).toBeGreaterThanOrEqual(4);
    expect(libFiles.length).toBeGreaterThanOrEqual(7);
    expect(actionFiles.length).toBeGreaterThanOrEqual(3);
    expect(pages.length).toBeGreaterThanOrEqual(6);
  });

  it.each([...libFiles, ...actionFiles].map((file) => [rel(file), file]))(
    "%s: every exported function is used by an isolation test",
    (_name, file) => {
      const missing = exportedFunctions(read(file)).filter(
        (name) => !new RegExp(`\\b${name}\\b`).test(isolationText),
      );
      expect(missing).toEqual([]);
    },
  );

  it.each(pages.map((page) => [page]))("%s is rendered by an isolation test", (page) => {
    expect(isolationText).toContain(`"@/${page.replace(/\.tsx$/, "")}"`);
  });
});
