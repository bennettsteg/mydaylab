import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

type Area = "student" | "fitness" | "shared" | "cli";

const SUBAPPS = ["student", "fitness"] as const;
const SUBAPP_ROOTS = ["components", "lib", "server-actions", "app"] as const;
const CLI_FROM_SRC = "../cli";

const SHARED_FILES_NAMING_A_SUBAPP: Record<string, { imports: string[]; reason: string }> = {
  "lib/session.integration.test.ts": {
    imports: ["server-actions/student/link-actions", "app/student/assignments/page"],
    reason: "uses a real Student action and page as the sample requests when proving the guard",
  },
};

export function areaOf(relPath: string): Area {
  if (isInside(relPath, CLI_FROM_SRC)) return "cli";
  for (const subapp of SUBAPPS) {
    if (SUBAPP_ROOTS.some((root) => isInside(relPath, `${root}/${subapp}`))) return subapp;
  }
  return "shared";
}

const isInside = (relPath: string, folder: string) =>
  relPath === folder || relPath.startsWith(`${folder}/`);

const SPECIFIER = /\b(?:from|import|require|mock|doMock|importActual)\s*\(?\s*["']([^"']+)["']/g;

export function localImports(file: string, source: string): string[] {
  const found: string[] = [];
  for (const [, specifier] of source.matchAll(SPECIFIER)) {
    if (specifier.startsWith("@/")) {
      found.push(specifier.slice(2));
    } else if (specifier.startsWith(".")) {
      found.push(path.posix.join(path.posix.dirname(file), specifier));
    }
  }
  return found;
}

const forbidden = (from: Area, to: Area) => to !== "shared" && from !== to;

export function findViolations(files: Record<string, string>): string[] {
  const violations: string[] = [];
  for (const [file, source] of Object.entries(files)) {
    const from = areaOf(file);
    for (const target of localImports(file, source)) {
      const to = areaOf(target);
      if (!forbidden(from, to)) continue;
      if (SHARED_FILES_NAMING_A_SUBAPP[file]?.imports.includes(target)) continue;
      violations.push(`${file} (${from}) imports ${target} (${to})`);
    }
  }
  return violations;
}

describe("findViolations", () => {
  it("accepts imports within a Sub-app and from a Sub-app into shared code", () => {
    expect(
      findViolations({
        "lib/student/courses/store.ts": `import { prisma } from "@/lib/db";\nimport { x } from "./validation";`,
        "components/fitness/Chart.tsx": `import { Button } from "@/components/ui/button";\nimport { y } from "../../lib/fitness/progress";`,
        "lib/session.ts": `import { prisma } from "@/lib/db";`,
      }),
    ).toEqual([]);
  });

  it("names Student code importing Fitness code", () => {
    expect(
      findViolations({ "components/student/Nav.tsx": `import { f } from "@/lib/fitness/log";` }),
    ).toEqual(["components/student/Nav.tsx (student) imports lib/fitness/log (fitness)"]);
  });

  it("names Fitness code importing Student code, by relative path too", () => {
    expect(
      findViolations({
        "server-actions/fitness/log-actions.ts": `import { s } from "../../lib/student/grades/currentGrade";`,
      }),
    ).toEqual([
      "server-actions/fitness/log-actions.ts (fitness) imports lib/student/grades/currentGrade (student)",
    ]);
  });

  it("names shared code importing either Sub-app, whatever the import form", () => {
    expect(
      findViolations({
        "lib/time/a.ts": `export { s } from "@/lib/student/x";`,
        "lib/push/b.ts": `import "@/components/fitness/y";`,
        "lib/accounts/c.ts": `const m = await import("@/server-actions/student/z");`,
        "lib/accounts/d.test.ts": `vi.mock("@/lib/fitness/w", () => ({}));`,
      }),
    ).toEqual([
      "lib/time/a.ts (shared) imports lib/student/x (student)",
      "lib/push/b.ts (shared) imports components/fitness/y (fitness)",
      "lib/accounts/c.ts (shared) imports server-actions/student/z (student)",
      "lib/accounts/d.test.ts (shared) imports lib/fitness/w (fitness)",
    ]);
  });

  it("treats each route tree as Sub-app code, and the Hub, login and root layout as shared", () => {
    expect(areaOf("app/student/assignments/page.tsx")).toBe("student");
    expect(areaOf("app/student/layout.tsx")).toBe("student");
    expect(areaOf("app/fitness/log/page.tsx")).toBe("fitness");
    expect(areaOf("app/(hub)/page.tsx")).toBe("shared");
    expect(areaOf("app/(hub)/settings/page.tsx")).toBe("shared");
    expect(areaOf("app/(auth)/login/page.tsx")).toBe("shared");
    expect(areaOf("app/layout.tsx")).toBe("shared");
    expect(areaOf("components/settings/SettingsView.tsx")).toBe("shared");
    expect(areaOf("lib/studentish.ts")).toBe("shared");
  });

  it("names any app code importing the account CLI, by relative or alias path", () => {
    expect(
      findViolations({
        "lib/accounts/store.ts": `import { main } from "../../../cli/account";`,
        "app/student/page.tsx": `import "@/../cli/account";`,
        "lib/session.ts": `const cli = await import("../../cli/account");`,
      }),
    ).toEqual([
      "lib/accounts/store.ts (shared) imports ../cli/account (cli)",
      "app/student/page.tsx (student) imports ../cli/account (cli)",
      "lib/session.ts (shared) imports ../cli/account (cli)",
    ]);
  });

  it("ignores packages", () => {
    expect(
      findViolations({ "lib/time/a.ts": `import React from "react";\nimport x from "@base-ui/react";` }),
    ).toEqual([]);
  });
});

const SRC = path.resolve(__dirname, "..");
const FILE_QUOTING_FORBIDDEN_IMPORTS_AS_FIXTURES = "lib/folderBoundary.test.ts";
const sources = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => /\.(ts|tsx)$/.test(file) && !file.startsWith("generated/"))
  .filter((file) => file !== FILE_QUOTING_FORBIDDEN_IMPORTS_AS_FIXTURES);

describe("the source tree", () => {
  it("found the Student and shared code it is meant to sweep", () => {
    const areas = new Set(sources.map(areaOf));
    expect(areas).toContain("student");
    expect(areas).toContain("shared");
    expect(sources).toEqual(
      expect.arrayContaining(["lib/session.ts", "lib/student/assignments/status.ts"]),
    );
  });

  it("keeps the Student, Fitness and shared areas apart, and the account CLI out of all three", () => {
    const files = Object.fromEntries(
      sources.map((file) => [file, readFileSync(path.join(SRC, file), "utf8")]),
    );

    expect(findViolations(files)).toEqual([]);
  });

  it("only allows exceptions that are still in use", () => {
    for (const [file, { imports }] of Object.entries(SHARED_FILES_NAMING_A_SUBAPP)) {
      const source = readFileSync(path.join(SRC, file), "utf8");
      for (const allowed of imports) expect(localImports(file, source)).toContain(allowed);
    }
  });
});
