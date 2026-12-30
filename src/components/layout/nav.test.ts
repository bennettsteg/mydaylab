import { Dumbbell, LayoutGrid, ListChecks, Settings, TrendingUp } from "lucide-react";
import { describe, expect, it } from "vitest";

import { type NavConfig, isMoreActive, isNavActive, moreSections, phoneTabs } from "./nav";

const fake: NavConfig = {
  brand: { name: "Fake", icon: Dumbbell },
  sections: [
    { href: "/fake", label: "Home", icon: Dumbbell, phoneTab: true, exact: true },
    { href: "/fake/log", label: "Log", icon: ListChecks, phoneTab: true, exact: false },
    { href: "/fake/progress", label: "Progress", icon: TrendingUp, phoneTab: true, exact: false },
    { href: "/fake/settings", label: "Settings", icon: Settings, phoneTab: false, exact: false },
  ],
  hub: { href: "/", label: "Hub", icon: LayoutGrid },
};

describe("phoneTabs and moreSections", () => {
  it("split a config's sections by the phoneTab flag, keeping order", () => {
    expect(phoneTabs(fake).map((s) => s.label)).toEqual(["Home", "Log", "Progress"]);
    expect(moreSections(fake).map((s) => s.label)).toEqual(["Settings"]);
  });
});

describe("isMoreActive", () => {
  it("is true on a section behind More, including nested paths", () => {
    expect(isMoreActive(fake, "/fake/settings")).toBe(true);
    expect(isMoreActive(fake, "/fake/settings/x")).toBe(true);
  });

  it("is false on a phone tab, and never for the Hub link", () => {
    expect(isMoreActive(fake, "/fake/log")).toBe(false);
    expect(isMoreActive(fake, "/fake")).toBe(false);
    expect(isMoreActive(fake, "/")).toBe(false);
  });
});

describe("isNavActive", () => {
  it("marks the root path active only on the root path", () => {
    expect(isNavActive("/", "/", true)).toBe(true);
    expect(isNavActive("/assignments", "/", true)).toBe(false);
  });

  it("marks a section active on its own path and on nested paths", () => {
    expect(isNavActive("/assignments", "/assignments", false)).toBe(true);
    expect(isNavActive("/assignments/abc123", "/assignments", false)).toBe(true);
  });

  it("does not mark a section active for a path that merely shares a prefix", () => {
    expect(isNavActive("/coursesfoo", "/courses", false)).toBe(false);
    expect(isNavActive("/calendar", "/courses", false)).toBe(false);
  });

  it("with exact, matches the path only, so a prefix-level home is not always lit", () => {
    expect(isNavActive("/fake", "/fake", true)).toBe(true);
    expect(isNavActive("/fake/log", "/fake", true)).toBe(false);
    expect(isNavActive("/fake/log", "/fake", false)).toBe(true);
  });
});
