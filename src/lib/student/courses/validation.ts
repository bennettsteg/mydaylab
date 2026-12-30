import { isValidTimeOfDay } from "@/lib/profile/validation";
import { formatTimeOfDay } from "@/lib/student/schedule/layout";
import { minutesSinceMidnight } from "@/lib/student/timeOfDay";

import { inWeekOrder, isWeekday, weekdayShortLabel, type Weekday } from "./weekday";

export interface CourseSchedule {
  days: Weekday[];
  start: string;
  end: string;
}

export interface CourseInput {
  name: string;
  code?: string | null;
  instructor?: string | null;
  location?: string | null;
  schedule: CourseSchedule | null;
}

export interface ParsedCourse {
  name: string;
  code: string | null;
  instructor: string | null;
  location: string | null;
  schedule: CourseSchedule | null;
}

type ParseScheduleResult = { ok: true; value: CourseSchedule | null } | { ok: false; error: string };

export type ParseCourseResult = { ok: true; value: ParsedCourse } | { ok: false; error: string };

function cleanText(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function parseSchedule(schedule: CourseSchedule | null): ParseScheduleResult {
  if (!schedule) return { ok: true, value: null };
  if (!schedule.days.every(isWeekday)) {
    return { ok: false, error: "Meeting days must be Monday to Friday." };
  }
  const days = inWeekOrder(schedule.days);
  if (days.length === 0) return { ok: true, value: null };

  const { start, end } = schedule;
  if (!isValidTimeOfDay(start) || !isValidTimeOfDay(end)) {
    return { ok: false, error: "Enter a start and end time for the meeting days." };
  }
  if (minutesSinceMidnight(end) <= minutesSinceMidnight(start)) {
    return { ok: false, error: "End time must be after start time." };
  }
  return { ok: true, value: { days, start, end } };
}

export function parseCourseInput(input: CourseInput): ParseCourseResult {
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Enter a course name." };

  const schedule = parseSchedule(input.schedule);
  if (!schedule.ok) return schedule;

  return {
    ok: true,
    value: {
      name,
      code: cleanText(input.code),
      instructor: cleanText(input.instructor),
      location: cleanText(input.location),
      schedule: schedule.value,
    },
  };
}

export function meetingSummary(daysOfWeek: Weekday[], startTime: string): string | null {
  if (daysOfWeek.length === 0 || !startTime) return null;
  const days = daysOfWeek.map(weekdayShortLabel).join(" / ");
  return `${days}, ${formatTimeOfDay(startTime)}`;
}
