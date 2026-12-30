import type { ActionResult } from "@/lib/actionResult";
import { prisma } from "@/lib/db";

import { asTimeOfDay } from "@/lib/time";

import { parseProfileInput, type Profile, type ProfileInput } from "./validation";

export async function getProfile(userId: string): Promise<Profile> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      name: true,
      program: true,
      termLabel: true,
      timezone: true,
      morningReminderTime: true,
      lastChanceReminderTime: true,
      remindersEnabled: true,
    },
  });
  return {
    ...user,
    morningReminderTime: asTimeOfDay(user.morningReminderTime),
    lastChanceReminderTime: asTimeOfDay(user.lastChanceReminderTime),
  };
}

export async function updateProfile(
  userId: string,
  input: ProfileInput,
): Promise<ActionResult> {
  const parsed = parseProfileInput(input);
  if (!parsed.ok) return parsed;

  await prisma.user.update({ where: { id: userId }, data: parsed.value });
  return { ok: true };
}
