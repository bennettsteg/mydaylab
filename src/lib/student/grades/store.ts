import { prisma } from "@/lib/db";
import type { Id } from "@/lib/ids";
import { dayOfUtcMidnight, type LocalDate, utcMidnightOf } from "@/lib/time";

import { currentGrade } from "./currentGrade";
import type { CategoryInput, ParsedEntry } from "./validation";

export interface GradeEntryRow {
  id: string;
  categoryId: string;
  name: string;
  pointsEarned: number;
  pointsPossible: number;
  date: LocalDate | null;
}

export interface GradeCategoryRow {
  id: string;
  name: string;
  weight: number;
  entries: GradeEntryRow[];
}

export interface CourseGrades {
  course: { id: string; name: string; code: string | null; instructor: string | null };
  categories: GradeCategoryRow[];
}

export async function courseGrades(userId: string, courseId: Id): Promise<CourseGrades | null> {
  const course = await prisma.course.findFirst({
    where: { id: courseId, userId },
    select: {
      id: true,
      name: true,
      code: true,
      instructor: true,
      gradeCategories: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          name: true,
          weight: true,
          entries: {
            orderBy: [{ date: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
            select: {
              id: true,
              categoryId: true,
              name: true,
              pointsEarned: true,
              pointsPossible: true,
              date: true,
            },
          },
        },
      },
    },
  });
  if (!course) return null;
  const { gradeCategories, ...rest } = course;
  return {
    course: rest,
    categories: gradeCategories.map((category) => ({
      ...category,
      entries: category.entries.map((entry) => ({
        ...entry,
        date: entry.date && dayOfUtcMidnight(entry.date),
      })),
    })),
  };
}

export async function currentGradesByCourse(
  userId: string,
): Promise<Record<string, number | null>> {
  const courses = await prisma.course.findMany({
    where: { userId },
    select: {
      id: true,
      gradeCategories: {
        select: { weight: true, entries: { select: { pointsEarned: true, pointsPossible: true } } },
      },
    },
  });
  const grades: Record<string, number | null> = {};
  for (const course of courses) {
    const grade = currentGrade(course.gradeCategories);
    grades[course.id] = grade.kind === "graded" ? grade.percent : null;
  }
  return grades;
}

export async function addCategory(userId: string, courseId: Id, input: CategoryInput) {
  const course = await prisma.course.findFirst({ where: { id: courseId, userId }, select: { id: true } });
  if (!course) return null;
  return prisma.gradeCategory.create({ data: { courseId, name: input.name, weight: input.weight } });
}

export async function updateCategory(
  userId: string,
  categoryId: Id,
  input: CategoryInput,
): Promise<boolean> {
  const { count } = await prisma.gradeCategory.updateMany({
    where: { id: categoryId, course: { userId } },
    data: { name: input.name, weight: input.weight },
  });
  return count > 0;
}

export async function categoryDeleteImpact(
  userId: string,
  categoryId: Id,
): Promise<{ entries: number } | null> {
  const category = await prisma.gradeCategory.findFirst({
    where: { id: categoryId, course: { userId } },
    select: { _count: { select: { entries: true } } },
  });
  return category ? { entries: category._count.entries } : null;
}

export async function deleteCategory(userId: string, categoryId: Id): Promise<boolean> {
  const { count } = await prisma.gradeCategory.deleteMany({
    where: { id: categoryId, course: { userId } },
  });
  return count > 0;
}

async function categoryInUsersCourse(userId: string, courseId: string, categoryId: Id) {
  const category = await prisma.gradeCategory.findFirst({
    where: { id: categoryId, courseId, course: { userId } },
    select: { id: true },
  });
  return category !== null;
}

function entryData(input: ParsedEntry) {
  return { ...input, date: input.date && utcMidnightOf(input.date) };
}

export async function addEntry(
  userId: string,
  courseId: Id,
  input: ParsedEntry,
): Promise<boolean> {
  if (!(await categoryInUsersCourse(userId, courseId, input.categoryId))) return false;
  await prisma.gradeEntry.create({ data: { courseId, ...entryData(input) } });
  return true;
}

export async function updateEntry(
  userId: string,
  entryId: Id,
  input: ParsedEntry,
): Promise<boolean> {
  const existing = await prisma.gradeEntry.findFirst({
    where: { id: entryId, course: { userId } },
    select: { courseId: true },
  });
  if (!existing) return false;
  if (!(await categoryInUsersCourse(userId, existing.courseId, input.categoryId))) return false;
  const { count } = await prisma.gradeEntry.updateMany({
    where: { id: entryId, course: { userId } },
    data: entryData(input),
  });
  return count > 0;
}

export async function deleteEntry(userId: string, entryId: Id): Promise<boolean> {
  const { count } = await prisma.gradeEntry.deleteMany({
    where: { id: entryId, course: { userId } },
  });
  return count > 0;
}
