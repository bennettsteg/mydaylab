import { dayNumber, daysOfWeek, type LocalDate, utcMidnightOf, type Week } from "@/lib/time";

export function daysSince(day: LocalDate, today: LocalDate): number {
  return dayNumber(today) - dayNumber(day);
}

export function daysAgoLabel(days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

export interface WeekDot {
  date: LocalDate;
  /** One-letter weekday label, Monday first. */
  letter: string;
  weekday: string;
  /** Logs with Sets dated this day. */
  logCount: number;
  isToday: boolean;
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** The seven days of `week`, Monday first, each with how many Logs with Sets fall on it. */
export function weekDots(week: Week, today: LocalDate, logDates: readonly LocalDate[]): WeekDot[] {
  return daysOfWeek(week).map((date, index) => ({
    date,
    letter: WEEKDAYS[index][0],
    weekday: WEEKDAYS[index],
    logCount: logDates.filter((logDate) => logDate === date).length,
    isToday: date === today,
  }));
}

/** The weekday name of a plain day, with no time zone maths. */
export function weekdayName(day: LocalDate): string {
  return WEEKDAYS[(utcMidnightOf(day).getUTCDay() + 6) % 7];
}

/** "Bench Press, Incline Press +3": the first names, then how many more. */
export function exerciseSummary(names: readonly string[], shown = 2): string {
  if (names.length === 0) return "No exercises yet";
  const head = names.slice(0, shown).join(", ");
  return names.length > shown ? `${head} +${names.length - shown}` : head;
}
