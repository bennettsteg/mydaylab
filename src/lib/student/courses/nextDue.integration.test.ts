import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { earliestDueByCourse } from "./nextDue";

const USER_ID = `next-due-test-${process.pid}-${Date.now()}`;
const OTHER_USER_ID = `next-due-other-${process.pid}-${Date.now()}`;

const LONG_PAST = "2000-01-01T12:00:00.000Z";
const LONG_PAST_TWO_DAYS_LATER = "2000-01-03T12:00:00.000Z";
const FAR_FUTURE = "2999-01-05T12:00:00.000Z";

async function course(userId: string, name: string, dueAts: string[]) {
  return prisma.course.create({
    data: {
      userId,
      name,
      daysOfWeek: ["MONDAY"],
      startTime: "09:00",
      endTime: "10:00",
      assignments: {
        create: dueAts.map((dueAt, i) => ({ userId, title: `Work ${i}`, dueAt: new Date(dueAt) })),
      },
    },
  });
}

beforeAll(async () => {
  await prisma.user.create({ data: { id: USER_ID } });
  await prisma.user.create({ data: { id: OTHER_USER_ID } });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [USER_ID, OTHER_USER_ID] } } });
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.course.deleteMany({ where: { userId: { in: [USER_ID, OTHER_USER_ID] } } });
});

describe("earliestDueByCourse", () => {
  it("is each Course's earliest open Assignment, overdue work included", async () => {
    const mixed = await course(USER_ID, "Mixed", [FAR_FUTURE, LONG_PAST_TWO_DAYS_LATER, LONG_PAST]);
    const onlyOverdue = await course(USER_ID, "Only overdue", [LONG_PAST_TWO_DAYS_LATER]);

    const due = await earliestDueByCourse(USER_ID);

    expect(due.get(mixed.id)).toEqual(new Date(LONG_PAST));
    expect(due.get(onlyOverdue.id)).toEqual(new Date(LONG_PAST_TWO_DAYS_LATER));
  });

  it("has no entry for a Course without Assignments, nor for another user's Courses", async () => {
    const empty = await course(USER_ID, "Empty", []);
    const theirs = await course(OTHER_USER_ID, "Theirs", [FAR_FUTURE]);

    const due = await earliestDueByCourse(USER_ID);

    expect(due.has(empty.id)).toBe(false);
    expect(due.has(theirs.id)).toBe(false);
  });
});
