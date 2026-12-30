import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { getProfile, updateProfile } from "./profile";
import { DEFAULT_TIMEZONE, type ProfileInput } from "./validation";

const USER_ID = `profile-test-${process.pid}-${Date.now()}`;
const EMAIL = `${USER_ID}@example.edu`;

const input: ProfileInput = {
  name: "Ada Lovelace",
  program: "Computer Science",
  termLabel: "Fall 2026",
  timezone: "America/Chicago",
  morningReminderTime: "07:30",
  lastChanceReminderTime: "22:45",
  remindersEnabled: true,
};

beforeAll(async () => {
  await prisma.user.create({ data: { id: USER_ID, email: EMAIL } });
});

afterAll(async () => {
  await prisma.user.delete({ where: { id: USER_ID } });
  await prisma.$disconnect();
});

describe("profile", () => {
  it("starts with reminders off, 08:00/23:30 and America/Chicago, and exposes no email", async () => {
    expect(await getProfile(USER_ID)).toEqual({
      name: null,
      program: null,
      termLabel: null,
      timezone: "America/Chicago",
      morningReminderTime: "08:00",
      lastChanceReminderTime: "23:30",
      remindersEnabled: false,
    });
  });

  it("gives a new account DEFAULT_TIMEZONE, the zone the database's column default sets", async () => {
    const freshUserId = `${USER_ID}-fresh`;
    await prisma.user.create({ data: { id: freshUserId } });
    try {
      expect((await getProfile(freshUserId)).timezone).toBe(DEFAULT_TIMEZONE);
    } finally {
      await prisma.user.delete({ where: { id: freshUserId } });
    }
  });

  it("saves the profile and reminder preferences so a later read returns them", async () => {
    const result = await updateProfile(USER_ID, input);

    expect(result).toEqual({ ok: true });
    expect(await getProfile(USER_ID)).toEqual(input);
  });

  it("turns reminders off without losing the chosen time or timezone", async () => {
    await updateProfile(USER_ID, input);

    await updateProfile(USER_ID, { ...input, remindersEnabled: false });

    expect(await getProfile(USER_ID)).toMatchObject({
      remindersEnabled: false,
      morningReminderTime: "07:30",
      lastChanceReminderTime: "22:45",
      timezone: "America/Chicago",
    });
  });

  it("clears Program and Term when they are submitted blank", async () => {
    await updateProfile(USER_ID, input);

    await updateProfile(USER_ID, { ...input, program: "  ", termLabel: "" });

    expect(await getProfile(USER_ID)).toMatchObject({ program: null, termLabel: null });
  });

  it("refuses an invalid timezone and leaves the saved profile unchanged", async () => {
    await updateProfile(USER_ID, input);

    const result = await updateProfile(USER_ID, { ...input, timezone: "Mars/Phobos", name: "Nope" });

    expect(result).toEqual({ ok: false, error: "Choose a valid timezone." });
    expect(await getProfile(USER_ID)).toEqual(input);
  });
});
