import { describe, expect, it } from "vitest";

import { isSectionActive } from "@/components/layout/nav";

import { studentNav } from "./nav";

const [dashboard, ...others] = studentNav.sections;

describe("the Student nav", () => {
  it("lights the Dashboard only on its own path", () => {
    expect(dashboard.href).toBe("/student");
    expect(isSectionActive("/student", dashboard)).toBe(true);
    expect(isSectionActive("/student/assignments", dashboard)).toBe(false);
  });

  it("lights every other section on its path and below it", () => {
    for (const section of others) {
      expect(section.exact).toBe(false);
      expect(isSectionActive(section.href, section)).toBe(true);
      expect(isSectionActive(`${section.href}/abc`, section)).toBe(true);
      expect(isSectionActive("/student", section)).toBe(false);
    }
  });
});
