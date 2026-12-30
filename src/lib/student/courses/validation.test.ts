import { describe, expect, it } from "vitest";

import type { Weekday } from "./weekday";
import { meetingSummary, parseCourseInput, type CourseInput, type CourseSchedule } from "./validation";
import { asTimeOfDay } from "@/lib/time";

const base: CourseInput = {
  name: "Web Applications",
  schedule: { days: ["TUESDAY", "THURSDAY"], start: "09:30", end: "10:45" },
};

const withSchedule = (schedule: Partial<CourseSchedule>): CourseInput => ({
  ...base,
  schedule: { ...base.schedule!, ...schedule },
});

function ok(input: CourseInput) {
  const parsed = parseCourseInput(input);
  if (!parsed.ok) throw new Error(`expected ok, got: ${parsed.error}`);
  return parsed.value;
}

function error(input: CourseInput) {
  const parsed = parseCourseInput(input);
  if (parsed.ok) throw new Error("expected an error");
  return parsed.error;
}

describe("parseCourseInput", () => {
  it("accepts a scheduled Course and trims the text fields", () => {
    expect(
      ok({ ...base, name: "  Web Applications ", code: " CS 201 ", instructor: " Dr. X ", location: " " }),
    ).toEqual({
      name: "Web Applications",
      code: "CS 201",
      instructor: "Dr. X",
      location: null,
      schedule: { days: ["TUESDAY", "THURSDAY"], start: "09:30", end: "10:45" },
    });
  });

  it("requires a name once trimmed", () => {
    expect(error({ ...base, name: "   " })).toMatch(/name/i);
  });

  it("allows an unscheduled Course: no schedule at all", () => {
    expect(ok({ ...base, schedule: null }).schedule).toBeNull();
  });

  it("treats a schedule with no days as unscheduled even if times were sent", () => {
    expect(ok(withSchedule({ days: [] })).schedule).toBeNull();
  });

  it("requires valid times when days are chosen", () => {
    expect(error(withSchedule({ start: asTimeOfDay(""), end: asTimeOfDay("") }))).toMatch(/time/i);
    expect(error(withSchedule({ start: asTimeOfDay("9:30") }))).toMatch(/time/i);
    expect(error(withSchedule({ end: asTimeOfDay("24:00") }))).toMatch(/time/i);
  });

  it("requires the end time to be after the start time when days are chosen", () => {
    expect(error(withSchedule({ start: asTimeOfDay("10:45"), end: asTimeOfDay("10:45") }))).toMatch(/after/i);
    expect(error(withSchedule({ start: asTimeOfDay("11:00"), end: asTimeOfDay("10:00") }))).toMatch(/after/i);
  });

  it("only accepts Monday to Friday", () => {
    const invalid = (days: unknown[]) => withSchedule({ days: days as Weekday[] });
    expect(error(invalid(["SATURDAY"]))).toMatch(/day/i);
    expect(error(invalid(["SUNDAY"]))).toMatch(/day/i);
    expect(error(invalid(["Monday"]))).toMatch(/day/i);
    expect(error(invalid([1]))).toMatch(/day/i);
    expect(error(invalid([null]))).toMatch(/day/i);
  });

  it("sorts days from Monday and drops duplicates", () => {
    expect(
      ok(withSchedule({ days: ["THURSDAY", "TUESDAY", "THURSDAY", "MONDAY"] })).schedule?.days,
    ).toEqual(["MONDAY", "TUESDAY", "THURSDAY"]);
  });
});

describe("meetingSummary", () => {
  it("lists the days and start time of a scheduled Course", () => {
    expect(meetingSummary(["TUESDAY", "THURSDAY"], asTimeOfDay("09:30"))).toBe("Tue / Thu, 9:30 AM");
  });

  it("is null for an unscheduled Course", () => {
    expect(meetingSummary([], asTimeOfDay(""))).toBeNull();
  });
});
