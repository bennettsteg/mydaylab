import { isValidTimeOfDay } from "@/lib/profile/validation";
import { formatTimeOfDay } from "@/lib/student/schedule/layout";
import { minutesSinceMidnight } from "@/lib/student/timeOfDay";

export interface CourseInput {
  name: string;
  code?: string | null;
  instructor?: string | null;
  location?: string | null;
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
}

export interface ParsedCourse {
  name: string;
  code: string | null;
  instructor: string | null;
  location: string | null;
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
}

export type ParseCourseResult = { ok: true; value: ParsedCourse } | { ok: false; error: string };

const ISO_WEEKDAY_ABBREVIATIONS: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
};

function cleanText(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

export function parseCourseInput(input: CourseInput): ParseCourseResult {
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Enter a course name." };

  if (!input.daysOfWeek.every((day) => Number.isInteger(day) && day >= 1 && day <= 5)) {
    return { ok: false, error: "Meeting days must be Monday to Friday." };
  }
  const daysOfWeek = [...new Set(input.daysOfWeek)].sort((a, b) => a - b);

  let startTime = "";
  let endTime = "";
  if (daysOfWeek.length > 0) {
    if (!isValidTimeOfDay(input.startTime) || !isValidTimeOfDay(input.endTime)) {
      return { ok: false, error: "Enter a start and end time for the meeting days." };
    }
    if (minutesSinceMidnight(input.endTime) <= minutesSinceMidnight(input.startTime)) {
      return { ok: false, error: "End time must be after start time." };
    }
    startTime = input.startTime;
    endTime = input.endTime;
  }

  return {
    ok: true,
    value: {
      name,
      code: cleanText(input.code),
      instructor: cleanText(input.instructor),
      location: cleanText(input.location),
      daysOfWeek,
      startTime,
      endTime,
    },
  };
}

export function meetingSummary(daysOfWeek: number[], startTime: string): string | null {
  if (daysOfWeek.length === 0 || !startTime) return null;
  const days = daysOfWeek.map((d) => ISO_WEEKDAY_ABBREVIATIONS[d]).join(" / ");
  return `${days}, ${formatTimeOfDay(startTime)}`;
}
