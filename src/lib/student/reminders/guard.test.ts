import { describe, expect, it } from "vitest";

import {
  reminderDue,
  reminderPending,
  type ReminderGuardInput,
  type ReminderPendingInput,
} from "./guard";
import { asLocalDate, asTimeOfDay } from "@/lib/time";

const NY = "America/New_York";
const NY_SPRING_FORWARD_2027 = "2027-03-14";

const pending: ReminderPendingInput = {
  remindersEnabled: true,
  reminderTime: asTimeOfDay("08:00"),
  timeZone: NY,
  lastSentLocalDate: null,
  now: new Date("2026-10-26T08:00:00-04:00"),
};

const base: ReminderGuardInput = { ...pending, dueTodayCount: 2 };

const due = (overrides: Partial<ReminderGuardInput> = {}) => reminderDue({ ...base, ...overrides });

describe("reminderDue", () => {
  it("is not due a minute before the reminder time", () => {
    expect(due({ now: new Date("2026-10-26T07:59:00-04:00") })).toBe(false);
  });

  it("is due exactly at the reminder time", () => {
    expect(due({ now: new Date("2026-10-26T08:00:00-04:00") })).toBe(true);
  });

  it("is still due long after the reminder time, so a late tick or a restart catches up", () => {
    expect(due({ now: new Date("2026-10-26T22:00:00-04:00") })).toBe(true);
  });

  it("is not due when a Reminder was already sent today (local date)", () => {
    expect(due({ lastSentLocalDate: asLocalDate("2026-10-26") })).toBe(false);
  });

  it("is due again on the next local day", () => {
    expect(due({ lastSentLocalDate: asLocalDate("2026-10-25") })).toBe(true);
  });

  it("waits 15 minutes after a failed attempt, then is due again", () => {
    const failed = new Date("2026-10-26T08:00:00-04:00");
    expect(due({ lastFailedAt: failed, now: new Date("2026-10-26T08:14:59-04:00") })).toBe(false);
    expect(due({ lastFailedAt: failed, now: new Date("2026-10-26T08:15:00-04:00") })).toBe(true);
  });

  it("is not due when nothing is due today", () => {
    expect(due({ dueTodayCount: 0 })).toBe(false);
  });

  it("is not due when reminders are disabled", () => {
    expect(due({ remindersEnabled: false })).toBe(false);
  });

  it("reads the reminder time in the user's timezone, not UTC", () => {
    const sevenThirtyInNewYork = new Date("2026-10-26T07:30:00-04:00");
    expect(due({ now: sevenThirtyInNewYork })).toBe(false);
    expect(due({ timeZone: "UTC", now: sevenThirtyInNewYork })).toBe(true);
  });

  it("uses the local date, not the UTC date, for 'already sent today'", () => {
    const now = new Date("2026-10-26T23:30:00-04:00");
    expect(due({ now, lastSentLocalDate: asLocalDate("2026-10-26") })).toBe(false);
    expect(due({ now, lastSentLocalDate: asLocalDate("2026-10-27") })).toBe(true);
  });

  it("fires on a spring-forward day when the reminder time is skipped", () => {
    const input = { reminderTime: asTimeOfDay("02:30"), timeZone: NY };
    const lastMinuteBeforeTheJump = new Date(`${NY_SPRING_FORWARD_2027}T01:59:00-05:00`);
    const firstMinuteAfterTheJump = new Date(`${NY_SPRING_FORWARD_2027}T03:00:00-04:00`);
    expect(due({ ...input, now: lastMinuteBeforeTheJump })).toBe(false);
    expect(due({ ...input, now: firstMinuteAfterTheJump })).toBe(true);
  });
});

describe("reminderPending", () => {
  it("is every check but the count, so the tick can ask it before counting Assignments", () => {
    expect(reminderPending(pending)).toBe(true);
    expect(reminderPending({ ...pending, lastSentLocalDate: asLocalDate("2026-10-26") })).toBe(false);
  });
});
