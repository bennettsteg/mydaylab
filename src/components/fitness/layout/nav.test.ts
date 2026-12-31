import { describe, expect, it } from "vitest";

import { isSectionActive } from "@/components/layout/nav";

import { fitnessNav, isLoggingScreen } from "./nav";

const [dashboard, ...others] = fitnessNav.sections;

describe("the Fitness nav", () => {
  it("lights the Dashboard only on its own path", () => {
    expect(dashboard.href).toBe("/fitness");
    expect(isSectionActive("/fitness", dashboard)).toBe(true);
    expect(isSectionActive("/fitness/log", dashboard)).toBe(false);
  });

  it("lights every other section on its path and below it", () => {
    for (const section of others) {
      expect(section.exact).toBe(false);
      expect(isSectionActive(section.href, section)).toBe(true);
      expect(isSectionActive(`${section.href}/abc`, section)).toBe(true);
      expect(isSectionActive("/fitness", section)).toBe(false);
    }
  });
});

describe("isLoggingScreen", () => {
  it("is true on one workout log's page and nowhere else", () => {
    expect(isLoggingScreen("/fitness/log/abc123")).toBe(true);
    expect(isLoggingScreen("/fitness/log/abc123/")).toBe(true);
    expect(isLoggingScreen("/fitness/log")).toBe(false);
    expect(isLoggingScreen("/fitness")).toBe(false);
    expect(isLoggingScreen("/fitness/progress")).toBe(false);
    expect(isLoggingScreen("/student/log/abc123")).toBe(false);
    expect(isLoggingScreen(null)).toBe(false);
  });
});
