import { describe, expect, it } from "vitest";

import { isValidTimeZone, parseProfileInput } from "./validation";

describe("isValidTimeZone", () => {
  it.each(["America/New_York", "Europe/London", "Asia/Kolkata", "UTC"])(
    "accepts the IANA name %s",
    (name) => {
      expect(isValidTimeZone(name)).toBe(true);
    },
  );

  it.each(["", "   ", "Mars/Phobos", "Not A Zone", "+05:00", "-08:00", "EST5EDT garbage"])(
    "rejects %j",
    (name) => {
      expect(isValidTimeZone(name)).toBe(false);
    },
  );
});

const valid = {
  name: "Ada Lovelace",
  program: "Computer Science",
  termLabel: "Fall 2026",
  timezone: "America/Chicago",
  morningReminderTime: "07:30",
  lastChanceReminderTime: "23:30",
  remindersEnabled: true,
};

describe("parseProfileInput", () => {
  it("accepts a complete valid profile", () => {
    expect(parseProfileInput(valid)).toEqual({ ok: true, value: valid });
  });

  it("trims text fields and stores blank ones as null", () => {
    const result = parseProfileInput({
      ...valid,
      name: "  Ada  ",
      program: "   ",
      termLabel: "",
    });

    expect(result).toEqual({
      ok: true,
      value: { ...valid, name: "Ada", program: null, termLabel: null },
    });
  });

  it("rejects an unknown timezone and says which field is wrong", () => {
    const result = parseProfileInput({ ...valid, timezone: "Mars/Phobos" });

    expect(result).toEqual({ ok: false, error: "Choose a valid timezone." });
  });

  it("rejects a malformed morning reminder time", () => {
    const result = parseProfileInput({ ...valid, morningReminderTime: "25:00" });

    expect(result).toEqual({
      ok: false,
      error: "Enter the morning reminder time as HH:mm (00:00-23:59).",
    });
  });

  it("rejects a malformed last-chance reminder time", () => {
    const result = parseProfileInput({ ...valid, lastChanceReminderTime: "25:00" });

    expect(result).toEqual({
      ok: false,
      error: "Enter the last-chance reminder time as HH:mm (00:00-23:59).",
    });
  });

  it("rejects over-long text instead of storing it", () => {
    const result = parseProfileInput({ ...valid, name: "x".repeat(101) });

    expect(result).toEqual({ ok: false, error: "Name must be 100 characters or fewer." });
  });
});
