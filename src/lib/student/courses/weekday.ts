import { Weekday as WeekdayEnum } from "@/generated/prisma/enums";

export type Weekday = WeekdayEnum;

export const WEEKDAYS: readonly Weekday[] = Object.values(WeekdayEnum);

const NAMES: Record<Weekday, { label: string; short: string }> = {
  MONDAY: { label: "Monday", short: "Mon" },
  TUESDAY: { label: "Tuesday", short: "Tue" },
  WEDNESDAY: { label: "Wednesday", short: "Wed" },
  THURSDAY: { label: "Thursday", short: "Thu" },
  FRIDAY: { label: "Friday", short: "Fri" },
};

export function isWeekday(value: unknown): value is Weekday {
  return typeof value === "string" && (WEEKDAYS as readonly string[]).includes(value);
}

export function weekdayLabel(day: Weekday): string {
  return NAMES[day].label;
}

export function weekdayShortLabel(day: Weekday): string {
  return NAMES[day].short;
}

export function inWeekOrder(days: readonly Weekday[]): Weekday[] {
  return WEEKDAYS.filter((day) => days.includes(day));
}
