import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import CourseDetailPage from "@/app/student/courses/[courseId]/page";
import CoursesPage from "@/app/student/courses/page";
import DashboardPage from "@/app/student/page";
import SchedulePage from "@/app/student/schedule/page";
import { prisma } from "@/lib/db";
import type { CourseInput } from "@/lib/student/courses/validation";
import {
  createCourse,
  deleteCourse,
  getCourseDropImpact,
  updateCourse,
} from "@/server-actions/student/course-actions";
import {
  addGradeCategory,
  addGradeEntry,
  deleteGradeCategory,
  deleteGradeEntry,
  getGradeCategoryDeleteImpact,
  updateGradeCategory,
  updateGradeEntry,
} from "@/server-actions/student/grade-actions";

const acting = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/session", () => ({ requireUserId: async () => acting.userId }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const RUN = `${process.pid}-${Date.now()}`;
const A = `course-isolation-a-${RUN}`;
const B = `course-isolation-b-${RUN}`;
const NO_SUCH_ID = `no-such-id-${RUN}`;
const NO_COURSE = { ok: false, error: "That course no longer exists." };
const NO_ITEM = { ok: false, error: "That course or item no longer exists." };

interface Account {
  course: string;
  category: string;
  entry: string;
}

let a: Account;
let b: Account;

const actAs = (userId: string) => {
  acting.userId = userId;
};

const courseInput = (name = "Rewritten"): CourseInput => ({
  name,
  daysOfWeek: ["MONDAY"],
  startTime: "09:00",
  endTime: "10:00",
});

const categoryInput = { name: "Rewritten", weight: 10 };
const entryInput = (categoryId: string, name = "Rewritten") => ({
  name,
  categoryId,
  pointsEarned: 1,
  pointsPossible: 100,
});

const addCourse = (userId: string, name: string) =>
  prisma.course.create({
    data: { userId, name, daysOfWeek: ["MONDAY"], startTime: "09:00", endTime: "10:00" },
  });

async function addAccount(userId: string, label: string, points: number): Promise<Account> {
  await prisma.user.create({ data: { id: userId } });
  const course = await addCourse(userId, `${label} Course`);
  const category = await prisma.gradeCategory.create({
    data: { courseId: course.id, name: `${label} exams`, weight: 100 },
  });
  const entry = await prisma.gradeEntry.create({
    data: {
      courseId: course.id,
      categoryId: category.id,
      name: `${label} midterm`,
      pointsEarned: points,
      pointsPossible: 100,
    },
  });
  return { course: course.id, category: category.id, entry: entry.id };
}

const ALPHA_MIDTERM_POINTS = 61;
const BRAVO_MIDTERM_POINTS = 87;

const snapshotOf = (userId: string) =>
  prisma.course.findMany({
    where: { userId },
    orderBy: { id: "asc" },
    include: {
      gradeCategories: { orderBy: { id: "asc" } },
      gradeEntries: { orderBy: { id: "asc" } },
    },
  });

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  a = await addAccount(A, "Alpha", ALPHA_MIDTERM_POINTS);
  b = await addAccount(B, "Bravo", BRAVO_MIDTERM_POINTS);
  actAs(B);
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.$disconnect();
});

const FORGED_ACTION_ARGUMENTS = [undefined, null, {}, { not: "" }];

describe("a Course id that isn't a string", () => {
  beforeEach(async () => {
    await addCourse(A, "Alpha second");
    actAs(A);
  });

  it.each(FORGED_ACTION_ARGUMENTS)("%j matches none of the caller's own Courses", async (forged) => {
    const before = await snapshotOf(A);
    const id = forged as unknown as string;

    expect(await getCourseDropImpact(id)).toBeNull();
    expect(await updateCourse(id, courseInput())).toEqual(NO_COURSE);
    expect(await deleteCourse(id)).toEqual(NO_COURSE);

    expect(await snapshotOf(A)).toEqual(before);
  });
});

describe("a Grade id that isn't a string", () => {
  beforeEach(async () => {
    const category = await prisma.gradeCategory.create({
      data: { courseId: a.course, name: "Alpha labs", weight: 50 },
    });
    await prisma.gradeEntry.create({
      data: {
        courseId: a.course,
        categoryId: category.id,
        name: "Alpha lab 1",
        pointsEarned: 5,
        pointsPossible: 10,
      },
    });
    actAs(A);
  });

  it.each(FORGED_ACTION_ARGUMENTS)("%j matches none of the caller's own rows", async (forged) => {
    const before = await snapshotOf(A);
    const id = forged as unknown as string;

    expect(await getGradeCategoryDeleteImpact(id)).toBeNull();
    expect(await addGradeCategory(id, categoryInput)).toEqual(NO_ITEM);
    expect(await updateGradeCategory(id, categoryInput)).toEqual(NO_ITEM);
    expect(await deleteGradeCategory(id)).toEqual(NO_ITEM);
    expect(await addGradeEntry(id, entryInput(a.category))).toEqual(NO_ITEM);
    expect(await updateGradeEntry(id, entryInput(a.category))).toEqual(NO_ITEM);
    expect(await deleteGradeEntry(id)).toEqual(NO_ITEM);

    expect(await snapshotOf(A)).toEqual(before);
  });

  it.each([{}, { not: "" }])("%j is not a Category an entry can be filed under", async (forged) => {
    const before = await snapshotOf(A);
    const input = entryInput(forged as unknown as string);
    const refusal = { ok: false, error: "Choose a category." };

    expect(await addGradeEntry(a.course, input)).toEqual(refusal);
    expect(await updateGradeEntry(a.entry, input)).toEqual(refusal);

    expect(await snapshotOf(A)).toEqual(before);
  });
});

describe("another account's Course, by id", () => {
  it.each([
    ["updated", (id: string) => updateCourse(id, courseInput()), NO_COURSE],
    ["dropped", (id: string) => deleteCourse(id), NO_COURSE],
    ["inspected before dropping", (id: string) => getCourseDropImpact(id), null],
  ])("can't be %s, and answers as a nonexistent id does", async (_name, attempt, answer) => {
    const before = await snapshotOf(A);

    expect(await attempt(a.course)).toEqual(answer);
    expect(await attempt(NO_SUCH_ID)).toEqual(answer);

    expect(await snapshotOf(A)).toEqual(before);
  });

  it("is still the owner's to inspect, update and drop", async () => {
    actAs(A);

    expect(await getCourseDropImpact(a.course)).toEqual({
      assignments: 0,
      gradeCategories: 1,
      gradeEntries: 1,
    });
    expect(await updateCourse(a.course, courseInput())).toEqual({ ok: true });
    expect(await deleteCourse(a.course)).toEqual({ ok: true });
    expect(await snapshotOf(A)).toEqual([]);
  });
});

describe("another account's Grade Categories and Grade Entries, by id", () => {
  it.each([
    {
      name: "adding a Category to its Course",
      theirs: () => a.course,
      attempt: (id: string) => addGradeCategory(id, categoryInput),
      answer: NO_ITEM,
    },
    {
      name: "updating its Category",
      theirs: () => a.category,
      attempt: (id: string) => updateGradeCategory(id, categoryInput),
      answer: NO_ITEM,
    },
    {
      name: "deleting its Category",
      theirs: () => a.category,
      attempt: (id: string) => deleteGradeCategory(id),
      answer: NO_ITEM,
    },
    {
      name: "inspecting its Category",
      theirs: () => a.category,
      attempt: (id: string) => getGradeCategoryDeleteImpact(id),
      answer: null,
    },
    {
      name: "adding an entry to its Course",
      theirs: () => a.course,
      attempt: (id: string) => addGradeEntry(id, entryInput(a.category)),
      answer: NO_ITEM,
    },
    {
      name: "updating its entry",
      theirs: () => a.entry,
      attempt: (id: string) => updateGradeEntry(id, entryInput(b.category)),
      answer: NO_ITEM,
    },
    {
      name: "deleting its entry",
      theirs: () => a.entry,
      attempt: (id: string) => deleteGradeEntry(id),
      answer: NO_ITEM,
    },
  ])("$name answers as a nonexistent id does, and changes nothing", async (c) => {
    const before = await snapshotOf(A);

    expect(await c.attempt(c.theirs())).toEqual(c.answer);
    expect(await c.attempt(NO_SUCH_ID)).toEqual(c.answer);

    expect(await snapshotOf(A)).toEqual(before);
  });

  it("are still the owner's to inspect, add, update and delete", async () => {
    actAs(A);

    expect(await getGradeCategoryDeleteImpact(a.category)).toEqual({ entries: 1 });
    expect(await addGradeCategory(a.course, categoryInput)).toEqual({ ok: true });
    expect(await updateGradeCategory(a.category, categoryInput)).toEqual({ ok: true });
    expect(await addGradeEntry(a.course, entryInput(a.category))).toEqual({ ok: true });
    expect(await updateGradeEntry(a.entry, entryInput(a.category, "Regraded"))).toEqual({
      ok: true,
    });
    expect(await prisma.gradeEntry.findUnique({ where: { id: a.entry } })).toMatchObject({
      name: "Regraded",
    });
    expect(await deleteGradeEntry(a.entry)).toEqual({ ok: true });
    expect(await deleteGradeCategory(a.category)).toEqual({ ok: true });
  });
});

describe("another account's ids inside the input", () => {
  const snapshotOfBoth = async () => [await snapshotOf(A), await snapshotOf(B)];

  it.each([
    ["adding an entry to its own Course", () => addGradeEntry(b.course, entryInput(a.category))],
    ["moving its own entry", () => updateGradeEntry(b.entry, entryInput(a.category))],
  ])("refuses %s under another account's Category", async (_name, attempt) => {
    const before = await snapshotOfBoth();

    expect(await attempt()).toEqual(NO_ITEM);

    expect(await snapshotOfBoth()).toEqual(before);
  });

  it("ignores a userId, so a Course can't be planted on or handed to another account", async () => {
    const smuggled = { ...courseInput("Planted"), userId: A };

    await createCourse(smuggled);
    await updateCourse(b.course, smuggled);

    expect(await prisma.course.count({ where: { userId: A } })).toBe(1);
    expect(await prisma.course.count({ where: { userId: B, name: "Planted" } })).toBe(2);
  });

  it("ignores a courseId, so no Category or entry lands on another account's Course", async () => {
    const before = await snapshotOf(A);
    const category = { ...categoryInput, courseId: a.course };
    const entry = { ...entryInput(b.category, "Planted"), courseId: a.course };

    await addGradeCategory(b.course, category);
    await updateGradeCategory(b.category, category);
    await addGradeEntry(b.course, entry);
    await updateGradeEntry(b.entry, entry);

    expect(await snapshotOf(A)).toEqual(before);
    expect(await prisma.gradeCategory.count({ where: { courseId: b.course } })).toBe(2);
    expect(await prisma.gradeEntry.count({ where: { courseId: b.course, name: "Planted" } })).toBe(
      2,
    );
  });
});

const serializedPageProps = async (page: Promise<unknown>) => JSON.stringify(await page);
const courseDetail = (courseId: string) =>
  CourseDetailPage({ params: Promise.resolve({ courseId }) });
// What Next's notFound() throws.
const NOT_FOUND_PAGE = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };

describe("what an account's pages show", () => {
  it("answers another account's Course detail page as a nonexistent one: not found", async () => {
    await expect(courseDetail(a.course)).rejects.toMatchObject(NOT_FOUND_PAGE);
    await expect(courseDetail(NO_SUCH_ID)).rejects.toMatchObject(NOT_FOUND_PAGE);
  });

  it("shows only its own Grade Scheme and entries on its Course detail page", async () => {
    const serialized = await serializedPageProps(courseDetail(b.course));

    expect(serialized).toContain("Bravo midterm");
    expect(serialized).toContain(`"pointsEarned":${BRAVO_MIDTERM_POINTS}`);
    expect(serialized).not.toContain("Alpha");
  });

  it.each([
    ["Courses", () => CoursesPage()],
    ["Schedule", () => SchedulePage()],
    ["the Dashboard", () => DashboardPage()],
  ])("%s has nothing of another account's", async (_name, page) => {
    const serialized = await serializedPageProps(page());

    expect(serialized).toContain("Bravo Course");
    expect(serialized).not.toContain("Alpha");
    expect(serialized).not.toContain(a.course);
  });

  it.each([
    ["Courses", () => CoursesPage()],
    ["the Dashboard", () => DashboardPage()],
  ])("computes Current Grade on %s from its own entries only", async (_name, page) => {
    const serialized = await serializedPageProps(page());

    expect(serialized).toContain(`"currentGradePercent":${BRAVO_MIDTERM_POINTS}`);
    expect(serialized).not.toContain(`"currentGradePercent":${ALPHA_MIDTERM_POINTS}`);
  });
});
