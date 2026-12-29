import { describe, expect, it } from "vitest";

import { isMoreActive, isSectionActive, moreSections, phoneTabs } from "@/components/layout/nav";

import { studentNav } from "./nav";

describe("student nav config", () => {
  it("lists the seven sections in the agreed sidebar order", () => {
    expect(studentNav.sections.map((s) => [s.label, s.href])).toEqual([
      ["Dashboard", "/student"],
      ["Assignments", "/student/assignments"],
      ["Courses", "/student/courses"],
      ["Schedule", "/student/schedule"],
      ["Calendar", "/student/calendar"],
      ["Links", "/student/links"],
      ["Settings", "/student/settings"],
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

  it("links back to the Hub at the root", () => {
    expect(studentNav.hub.href).toBe("/");
  });

  it("highlights the Dashboard only on its own page, not on every page under /student", () => {
    const [dashboard, assignments] = studentNav.sections;
    expect(isSectionActive("/student", dashboard)).toBe(true);
    expect(isSectionActive("/student/assignments", dashboard)).toBe(false);
    expect(isSectionActive("/student/assignments", assignments)).toBe(true);
    expect(isSectionActive("/student/courses/abc", studentNav.sections[2])).toBe(true);
  });

  it("highlights More when the current page is one of its sections", () => {
    expect(isMoreActive(studentNav, "/student/links")).toBe(true);
    expect(isMoreActive(studentNav, "/student/settings")).toBe(true);
    expect(isMoreActive(studentNav, "/student/courses")).toBe(false);
    expect(isMoreActive(studentNav, "/student")).toBe(false);
  });
});
