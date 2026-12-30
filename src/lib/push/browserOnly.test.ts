import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const BROWSER_ONLY_MODULES = ["lib/push/enableThisDevice", "lib/push/currentEndpoint"];

const SPECIFIER = /\b(?:from|import|require|mock|doMock|importActual)\s*\(?\s*["']([^"']+)["']/g;
const USE_CLIENT = /^\s*(?:\/\/[^\n]*\n\s*)*["']use client["']/;

const isTest = (file: string) => /\.test\.tsx?$/.test(file);

function resolvedImports(file: string, source: string): string[] {
  const resolved: string[] = [];
  for (const [, specifier] of source.matchAll(SPECIFIER)) {
    if (specifier.startsWith("@/")) resolved.push(specifier.slice(2));
    else if (specifier.startsWith(".")) {
      resolved.push(path.posix.join(path.posix.dirname(file), specifier));
    }
  }
  return resolved;
}

export function findServerImportsOfBrowserOnlyModules(files: Record<string, string>): string[] {
  const violations: string[] = [];
  for (const [file, source] of Object.entries(files)) {
    if (isTest(file) || USE_CLIENT.test(source)) continue;
    for (const target of resolvedImports(file, source)) {
      if (BROWSER_ONLY_MODULES.includes(target)) {
        violations.push(`${file} imports ${target}, which only runs in the browser`);
      }
    }
  }
  return violations;
}

describe("findServerImportsOfBrowserOnlyModules", () => {
  it("accepts a client component and a test importing a browser-only module", () => {
    expect(
      findServerImportsOfBrowserOnlyModules({
        "components/settings/Control.tsx": `"use client";\n\nimport { e } from "@/lib/push/enableThisDevice";`,
        "lib/push/currentEndpoint.test.ts": `import { currentEndpoint } from "./currentEndpoint";`,
      }),
    ).toEqual([]);
  });

  it("names a file without the client directive, by alias or relative path", () => {
    expect(
      findServerImportsOfBrowserOnlyModules({
        "server-actions/push-actions.ts": `"use server";\nimport { e } from "@/lib/push/enableThisDevice";`,
        "lib/push/send.ts": `import { c } from "./currentEndpoint";`,
        "app/(hub)/page.tsx": `export default async function Page() { return (await import("@/lib/push/currentEndpoint")); }`,
      }),
    ).toEqual([
      "server-actions/push-actions.ts imports lib/push/enableThisDevice, which only runs in the browser",
      "lib/push/send.ts imports lib/push/currentEndpoint, which only runs in the browser",
      "app/(hub)/page.tsx imports lib/push/currentEndpoint, which only runs in the browser",
    ]);
  });
});

const SRC = path.resolve(__dirname, "../..");
const sources = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => /\.(ts|tsx)$/.test(file) && !file.startsWith("generated/"))
  .filter((file) => file !== "lib/push/browserOnly.test.ts");

describe("the source tree", () => {
  it("only imports browser-only push modules from client components", () => {
    const files = Object.fromEntries(
      sources.map((file) => [file, readFileSync(path.join(SRC, file), "utf8")]),
    );

    expect(findServerImportsOfBrowserOnlyModules(files)).toEqual([]);
  });

  it("still finds the client components that use them", () => {
    const importers = sources.filter((file) =>
      resolvedImports(file, readFileSync(path.join(SRC, file), "utf8")).some((target) =>
        BROWSER_ONLY_MODULES.includes(target),
      ),
    );

    expect(importers).toEqual(
      expect.arrayContaining([
        "components/settings/EnableRemindersControl.tsx",
        "components/settings/SignOutButton.tsx",
      ]),
    );
  });
});
