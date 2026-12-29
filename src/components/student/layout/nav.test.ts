import { describe, expect, it } from "vitest";

import { isMoreActive, moreSections, phoneTabs } from "@/components/layout/nav";

import { studentNav } from "./nav";

describe("student nav config", () => {
  it("lists the seven sections in the agreed sidebar order", () => {
    expect(studentNav.sections.map((s) => [s.label, s.href])).toEqual([
      ["Dashboard", "/"],
      ["Assignments", "/assignments"],
      ["Courses", "/courses"],
      ["Schedule", "/schedule"],
      ["Calendar", "/calendar"],
      ["Links", "/links"],
      ["Settings", "/settings"],
    ]);
  });

  it("is branded Student and links back to the Hub", () => {
    expect(studentNav.brand.name).toBe("Student");
    expect(studentNav.hub.label).toBe("Hub");
  });

  it("puts three sections in the phone tab bar and the rest behind More", () => {
    expect(phoneTabs(studentNav).map((s) => s.label)).toEqual(["Dashboard", "Assignments", "Courses"]);
    expect(moreSections(studentNav).map((s) => s.label)).toEqual([
      "Schedule",
      "Calendar",
      "Links",
      "Settings",
    ]);
  });

  it("highlights More when the current page is one of its sections", () => {
    expect(isMoreActive(studentNav, "/links")).toBe(true);
    expect(isMoreActive(studentNav, "/settings")).toBe(true);
    expect(isMoreActive(studentNav, "/courses")).toBe(false);
    expect(isMoreActive(studentNav, "/")).toBe(false);
  });
});
