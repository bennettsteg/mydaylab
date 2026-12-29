import { describe, expect, it } from "vitest";

import { isMoreActive, isSectionActive, moreSections, phoneTabs } from "@/components/layout/nav";

import { fitnessNav } from "./nav";

const section = (label: string) => fitnessNav.sections.find((s) => s.label === label)!;

describe("fitness nav config", () => {
  it("lists the six sections in the agreed sidebar order", () => {
    expect(fitnessNav.sections.map((s) => [s.label, s.href])).toEqual([
      ["Dashboard", "/fitness"],
      ["Log", "/fitness/log"],
      ["Progress", "/fitness/progress"],
      ["Workouts", "/fitness/workouts"],
      ["Exercises", "/fitness/exercises"],
      ["Settings", "/fitness/settings"],
    ]);
  });

  it("is branded Fitness and links back to the Hub at the root", () => {
    expect(fitnessNav.brand.name).toBe("Fitness");
    expect(fitnessNav.hub).toMatchObject({ href: "/", label: "Hub" });
  });

  it("puts Dashboard, Log and Progress in the phone bar and the rest behind More", () => {
    expect(phoneTabs(fitnessNav).map((s) => s.label)).toEqual(["Dashboard", "Log", "Progress"]);
    expect(moreSections(fitnessNav).map((s) => s.label)).toEqual([
      "Workouts",
      "Exercises",
      "Settings",
    ]);
  });

  it("highlights the Dashboard only on its own page, not on every page under /fitness", () => {
    expect(isSectionActive("/fitness", section("Dashboard"))).toBe(true);
    expect(isSectionActive("/fitness/log", section("Dashboard"))).toBe(false);
    expect(isSectionActive("/fitness/log", section("Log"))).toBe(true);
    expect(isSectionActive("/fitness/exercises/abc", section("Exercises"))).toBe(true);
    expect(isSectionActive("/fitness/progress", section("Log"))).toBe(false);
  });

  it("highlights More when the current page is one of its sections", () => {
    expect(isMoreActive(fitnessNav, "/fitness/workouts")).toBe(true);
    expect(isMoreActive(fitnessNav, "/fitness/exercises/abc")).toBe(true);
    expect(isMoreActive(fitnessNav, "/fitness/settings")).toBe(true);
    expect(isMoreActive(fitnessNav, "/fitness")).toBe(false);
    expect(isMoreActive(fitnessNav, "/fitness/log")).toBe(false);
    expect(isMoreActive(fitnessNav, "/fitness/progress")).toBe(false);
  });
});
