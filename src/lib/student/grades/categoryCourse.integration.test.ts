import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

const USER_ID = `grade-fk-test-${process.pid}-${Date.now()}`;

const meeting = { daysOfWeek: [], startTime: "", endTime: "" };

async function courseWithCategory(name: string) {
  const course = await prisma.course.create({ data: { userId: USER_ID, name, ...meeting } });
  const category = await prisma.gradeCategory.create({
    data: { courseId: course.id, name: "Exams", weight: 100 },
  });
  return { course, category };
}

function entryData(courseId: string, categoryId: string) {
  return { courseId, categoryId, name: "Quiz", pointsEarned: 1, pointsPossible: 2 };
}

beforeAll(async () => {
  await prisma.user.create({ data: { id: USER_ID } });
});

afterAll(async () => {
  await prisma.user.delete({ where: { id: USER_ID } });
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.course.deleteMany({ where: { userId: USER_ID } });
});

describe("a Grade Entry's Course and its Category's Course", () => {
  it("accepts an Entry whose Course is its Category's Course", async () => {
    const { course, category } = await courseWithCategory("Web Applications");

    await prisma.gradeEntry.create({ data: entryData(course.id, category.id) });

    expect(await prisma.gradeEntry.count({ where: { courseId: course.id } })).toBe(1);
  });

  it("refuses, in the database, an Entry in another Course than its Category's", async () => {
    const mine = await courseWithCategory("Web Applications");
    const elsewhere = await courseWithCategory("Networking");

    await expect(
      prisma.gradeEntry.create({ data: entryData(elsewhere.course.id, mine.category.id) }),
    ).rejects.toMatchObject({ code: "P2003" });
    expect(await prisma.gradeEntry.count({ where: { courseId: elsewhere.course.id } })).toBe(0);
  });

  it("refuses, in the database, moving an Entry to a Course its Category isn't in", async () => {
    const mine = await courseWithCategory("Web Applications");
    const elsewhere = await courseWithCategory("Networking");
    const entry = await prisma.gradeEntry.create({ data: entryData(mine.course.id, mine.category.id) });

    await expect(
      prisma.gradeEntry.update({ where: { id: entry.id }, data: { courseId: elsewhere.course.id } }),
    ).rejects.toMatchObject({ code: "P2003" });
    await expect(
      prisma.gradeEntry.update({ where: { id: entry.id }, data: { categoryId: elsewhere.category.id } }),
    ).rejects.toMatchObject({ code: "P2003" });
  });

  it("still removes a Category's Entries with the Category", async () => {
    const { course, category } = await courseWithCategory("Web Applications");
    await prisma.gradeEntry.create({ data: entryData(course.id, category.id) });

    await prisma.gradeCategory.delete({ where: { id: category.id } });

    expect(await prisma.gradeEntry.count({ where: { courseId: course.id } })).toBe(0);
  });

  it("still removes Categories and Entries with their Course", async () => {
    const { course, category } = await courseWithCategory("Web Applications");
    await prisma.gradeEntry.create({ data: entryData(course.id, category.id) });

    await prisma.course.delete({ where: { id: course.id } });

    expect(await prisma.gradeCategory.count({ where: { id: category.id } })).toBe(0);
    expect(await prisma.gradeEntry.count({ where: { courseId: course.id } })).toBe(0);
  });
});
