import type { Weekday } from "@/lib/student/courses/weekday";
import type { TimeOfDay } from "@/lib/time";

interface CourseDTO {
  id: string;
  name: string;
  code: string | null;
  location: string | null;
  daysOfWeek: Weekday[];
  color: string | null;
}

export interface CourseScheduleDTO extends CourseDTO {
  startTime: TimeOfDay;
  endTime: TimeOfDay;
}

export interface CourseCardDTO extends CourseDTO {
  startTime: TimeOfDay | null;
  endTime: TimeOfDay | null;
  instructor: string | null;
  openAssignments: number;
  nextDueLabel: string | null;
  currentGradePercent: number | null;
}
