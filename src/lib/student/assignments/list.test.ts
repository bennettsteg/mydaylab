import { describe, expect, it } from "vitest";

import { asIsoInstant } from "@/lib/time";

import { DEFAULT_DUE_TIME, newAssignmentValues, visibleAssignments } from "./list";

const row = (title: string, courseId: string, dueAt: string) => ({
  title,
  courseId,
  dueAt: asIsoInstant(dueAt),
});

describe("visibleAssignments", () => {
  const rows = [
    row("Quiz", "web", "2026-10-30T12:00:00Z"),
    row("Lab", "web", "2026-10-27T12:00:00Z"),
    row("Worksheet", "net", "2026-10-27T12:00:00Z"),
    row("Project", "db", "2026-10-29T12:00:00Z"),
  ];

  it("sorts by due date, soonest first, breaking ties by title", () => {
    expect(visibleAssignments(rows, null).map((r) => r.title)).toEqual([
      "Lab",
      "Worksheet",
      "Project",
      "Quiz",
    ]);
  });

  it("shows only the chosen Course's Assignments when filtered", () => {
    expect(visibleAssignments(rows, "web").map((r) => r.title)).toEqual(["Lab", "Quiz"]);
  });

  it("returns nothing for a Course with no open Assignments", () => {
    expect(visibleAssignments(rows, "other")).toEqual([]);
  });

  it("does not reorder the input", () => {
    const copy = [...rows];
    visibleAssignments(rows, null);
    expect(rows).toEqual(copy);
  });
});

describe("DEFAULT_DUE_TIME", () => {
  it("is 11:59 PM as an HH:mm value", () => {
    expect(DEFAULT_DUE_TIME).toBe("23:59");
  });
});

describe("newAssignmentValues", () => {
  const lateEveningInChicago = new Date("2026-10-26T23:30:00-05:00");

  it("starts blank, due at the default time on today's local date", () => {
    expect(newAssignmentValues([], null, lateEveningInChicago, "America/Chicago")).toEqual({
      title: "",
      courseId: "",
      day: "2026-10-26",
      time: DEFAULT_DUE_TIME,
      notes: "",
    });
  });

  it("chooses the only Course, unless a Course is preselected", () => {
    const only = [{ id: "web" }];
    expect(newAssignmentValues(only, null, lateEveningInChicago, "UTC").courseId).toBe("web");
    expect(newAssignmentValues(only, "net", lateEveningInChicago, "UTC").courseId).toBe("net");
    const two = [{ id: "web" }, { id: "net" }];
    expect(newAssignmentValues(two, null, lateEveningInChicago, "UTC").courseId).toBe("");
  });
});
