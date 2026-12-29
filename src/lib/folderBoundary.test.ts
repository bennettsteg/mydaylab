import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// The Student and Fitness Sub-apps share only the login, the Account and Settings (spec #38). Each
// keeps its own components, library code, server actions and routes in its own folder; everything
// else under src/ is shared. Three rules, checked on every source file found on disk:
//
//   1. Student code never imports Fitness code.
//   2. Fitness code never imports Student code.
//   3. Shared code never imports either Sub-app.
//
// Sub-app code may import shared code freely.

type Area = "student" | "fitness" | "shared";

const SUBAPPS = ["student", "fitness"] as const;
// The folders a Sub-app owns, relative to src/.
const SUBAPP_ROOTS = ["components", "lib", "server-actions", "app"] as const;

// The Student pages still sit in the `(dashboard)` route group until they move under /student.
// Until then that group is Student code; delete this entry when the routes move.
const TRANSITIONAL_STUDENT_FOLDERS = ["app/(dashboard)"];
// Settings is shared by every Sub-app (it is mounted under each), so it is not Student code even
// while it sits in that group.
const SHARED_FOLDERS = ["app/(dashboard)/settings"];

// A shared file that has to name a Sub-app on purpose. Keep this list short and give the reason.
const ALLOWED: Record<string, { imports: string[]; reason: string }> = {
  "lib/session.integration.test.ts": {
    imports: ["server-actions/student/link-actions", "app/(dashboard)/assignments/page"],
    reason: "uses a real Student action and page as the sample requests when proving the guard",
  },
};

/** Which area a path (relative to src/, forward slashes, no extension needed) belongs to. */
export function areaOf(relPath: string): Area {
  if (SHARED_FOLDERS.some((folder) => isInside(relPath, folder))) return "shared";
  if (TRANSITIONAL_STUDENT_FOLDERS.some((folder) => isInside(relPath, folder))) return "student";
  for (const subapp of SUBAPPS) {
    if (SUBAPP_ROOTS.some((root) => isInside(relPath, `${root}/${subapp}`))) return subapp;
  }
  return "shared";
}

const isInside = (relPath: string, folder: string) =>
  relPath === folder || relPath.startsWith(`${folder}/`);

// `from "x"`, a bare `import "x"`, `import("x")`, `require("x")` and `vi.mock("x")`.
const SPECIFIER = /\b(?:from|import|require|mock|doMock|importActual)\s*\(?\s*["']([^"']+)["']/g;

/** The src-relative path each local import in `source` points at; packages are left out. */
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

/** One message per import that crosses a boundary. `files` maps a src-relative path to its text. */
export function findViolations(files: Record<string, string>): string[] {
  const violations: string[] = [];
  for (const [file, source] of Object.entries(files)) {
    const from = areaOf(file);
    for (const target of localImports(file, source)) {
      const to = areaOf(target);
      if (!forbidden(from, to)) continue;
      if (ALLOWED[file] && ALLOWED[file].imports.includes(target)) continue;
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

  it("treats the route trees as Sub-app code, and the Student pages still in (dashboard)", () => {
    expect(areaOf("app/student/assignments/page.tsx")).toBe("student");
    expect(areaOf("app/fitness/log/page.tsx")).toBe("fitness");
    expect(areaOf("app/(dashboard)/courses/page.tsx")).toBe("student");
    expect(areaOf("app/(dashboard)/settings/page.tsx")).toBe("shared");
    expect(areaOf("app/layout.tsx")).toBe("shared");
    expect(areaOf("lib/studentish.ts")).toBe("shared");
  });

  it("ignores packages", () => {
    expect(
      findViolations({ "lib/time/a.ts": `import React from "react";\nimport x from "@base-ui/react";` }),
    ).toEqual([]);
  });
});

// Found on disk, so a file added later is covered without being listed here.
const SRC = path.resolve(__dirname, "..");
const sources = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => /\.(ts|tsx)$/.test(file) && !file.startsWith("generated/"))
  // This file quotes forbidden imports as fixtures.
  .filter((file) => file !== "lib/folderBoundary.test.ts");

describe("the source tree", () => {
  it("found the Student and shared code it is meant to sweep", () => {
    const areas = new Set(sources.map(areaOf));
    expect(areas).toContain("student");
    expect(areas).toContain("shared");
    expect(sources).toEqual(
      expect.arrayContaining(["lib/session.ts", "lib/student/assignments/status.ts"]),
    );
  });

  it("keeps the Student, Fitness and shared areas apart", () => {
    const files = Object.fromEntries(
      sources.map((file) => [file, readFileSync(path.join(SRC, file), "utf8")]),
    );

    expect(findViolations(files)).toEqual([]);
  });

  it("only allows exceptions that are still in use", () => {
    for (const [file, { imports }] of Object.entries(ALLOWED)) {
      const source = readFileSync(path.join(SRC, file), "utf8");
      for (const allowed of imports) expect(localImports(file, source)).toContain(allowed);
    }
  });
});
