import { formatTimeOfDay } from "@/lib/student/schedule/layout";
import { compareTimesOfDay, parseTimeOfDay, type TimeOfDay } from "@/lib/time";

import { inWeekOrder, isWeekday, weekdayShortLabel, type Weekday } from "./weekday";

export interface CourseScheduleInput {
  days: Weekday[];
  start: string;
  end: string;
}

export interface CourseSchedule {
  days: Weekday[];
  start: TimeOfDay;
  end: TimeOfDay;
}

export interface CourseInput {
  name: string;
  code?: string | null;
  instructor?: string | null;
  location?: string | null;
  schedule: CourseScheduleInput | null;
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

function parseSchedule(schedule: CourseScheduleInput | null): ParseScheduleResult {
  if (!schedule) return { ok: true, value: null };
  if (!schedule.days.every(isWeekday)) {
    return { ok: false, error: "Meeting days must be Monday to Friday." };
  }
  const days = inWeekOrder(schedule.days);
  if (days.length === 0) return { ok: true, value: null };

  const start = parseTimeOfDay(schedule.start);
  const end = parseTimeOfDay(schedule.end);
  if (!start || !end) {
    return { ok: false, error: "Enter a start and end time for the meeting days." };
  }
  if (compareTimesOfDay(end, start) <= 0) {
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

export function meetingSummary(daysOfWeek: Weekday[], startTime: TimeOfDay | null): string | null {
  if (daysOfWeek.length === 0 || !startTime) return null;
  const days = daysOfWeek.map(weekdayShortLabel).join(" / ");
  return `${days}, ${formatTimeOfDay(startTime)}`;
}
