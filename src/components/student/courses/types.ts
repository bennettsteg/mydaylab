import type { Weekday } from "@/lib/student/courses/weekday";

export interface CourseScheduleDTO {
  id: string;
  name: string;
  code: string | null;
  location: string | null;
  daysOfWeek: Weekday[];
  startTime: string;
  endTime: string;
  color: string | null;
}

export interface CourseCardDTO extends CourseScheduleDTO {
  instructor: string | null;
  openAssignments: number;
  nextDueLabel: string | null;
  currentGradePercent: number | null;
}
