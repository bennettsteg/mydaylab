import { describe, expect, it } from "vitest";

import { HUB_SUBAPPS } from "./subapps";

describe("the Hub's Sub-app tiles", () => {
  it("lists Student then Fitness", () => {
    expect(HUB_SUBAPPS.map((s) => s.name)).toEqual(["Student", "Fitness"]);
  });

  it("opens Student at its /student Dashboard", () => {
    expect(HUB_SUBAPPS[0]).toMatchObject({ available: true, href: "/student" });
  });

  it("opens Fitness at its /fitness Dashboard", () => {
    expect(HUB_SUBAPPS[1]).toMatchObject({ available: true, href: "/fitness" });
  });

  it("gives each tile its own icon and accent, so the two are told apart at a glance", () => {
    expect(new Set(HUB_SUBAPPS.map((s) => s.icon)).size).toBe(HUB_SUBAPPS.length);
    expect(new Set(HUB_SUBAPPS.map((s) => s.accent)).size).toBe(HUB_SUBAPPS.length);
  });
});
