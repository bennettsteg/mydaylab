import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import AssignmentsPage from "@/app/(dashboard)/assignments/page";
import CalendarPage from "@/app/(dashboard)/calendar/page";
import CoursesPage from "@/app/(dashboard)/courses/page";
import DashboardPage from "@/app/(dashboard)/page";
import { prisma } from "@/lib/db";
import { runReminderTick } from "@/lib/student/reminders/tick";
import {
  completeAssignment,
  createAssignment,
  updateAssignment,
} from "@/server-actions/student/assignment-actions";
import { deleteCourse, getCourseDropImpact } from "@/server-actions/student/course-actions";

// Live-database tests that one account can't reach another's Assignments, through the server
// actions and pages themselves. Two accounts, A (the owner of what is attacked) and B. Only the
// session is stood in for: session.integration.test.ts proves who requireUserId() answers with.

const acting = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/session", () => ({ requireUserId: async () => acting.userId }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const RUN = `${process.pid}-${Date.now()}`;
const A = `isolation-a-${RUN}`;
const B = `isolation-b-${RUN}`;
const NO_SUCH_ID = `no-such-id-${RUN}`;
const NOT_FOUND = { ok: false, error: "That assignment no longer exists." };

let aCourse: string;
let bCourse: string;
let aAssignment: string;
let bAssignment: string;

const actAs = (userId: string) => {
  acting.userId = userId;
};
const row = (id: string) => prisma.assignment.findUnique({ where: { id } });
const input = (courseId: string, title = "Rewritten") => ({
  title,
  courseId,
  notes: null,
  dueAt: "2027-01-15T12:00:00.000Z",
});

async function addAccount(userId: string, courseName: string, title: string) {
  await prisma.user.create({ data: { id: userId } });
  const course = await prisma.course.create({
    data: { userId, name: courseName, daysOfWeek: [], startTime: "", endTime: "" },
  });
  const assignment = await prisma.assignment.create({
    data: { userId, courseId: course.id, title, notes: `${title} notes`, dueAt: new Date() },
  });
  return [course.id, assignment.id];
}

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  [aCourse, aAssignment] = await addAccount(A, "Alpha Course", "Alpha essay");
  [bCourse, bAssignment] = await addAccount(B, "Bravo Course", "Bravo lab");
  actAs(B);
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.$disconnect();
});

describe("another account's Assignment, by id", () => {
  it("can't be updated, and answers as a nonexistent id does", async () => {
    const before = await row(aAssignment);

    expect(await updateAssignment(aAssignment, input(bCourse))).toEqual(NOT_FOUND);
    expect(await updateAssignment(NO_SUCH_ID, input(bCourse))).toEqual(NOT_FOUND);

    expect(await row(aAssignment)).toEqual(before);
  });

  it("can't be completed (deleted), and answers as a nonexistent id does", async () => {
    const before = await row(aAssignment);

    expect(await completeAssignment(aAssignment)).toEqual(NOT_FOUND);
    expect(await completeAssignment(NO_SUCH_ID)).toEqual(NOT_FOUND);

    expect(await row(aAssignment)).toEqual(before);
  });

  it("is still the owner's to update and complete", async () => {
    actAs(A);

    expect(await updateAssignment(aAssignment, input(aCourse))).toEqual({ ok: true });
    expect(await row(aAssignment)).toMatchObject({ userId: A, title: "Rewritten" });
    expect(await completeAssignment(aAssignment)).toEqual({ ok: true });
    expect(await row(aAssignment)).toBeNull();
  });
});

// Server action arguments are whatever the client sends, whatever their TypeScript types say.
describe("an id that isn't a string", () => {
  const ownAssignments = () =>
    prisma.assignment.findMany({ where: { userId: A }, orderBy: { id: "asc" } });

  beforeEach(async () => {
    await prisma.assignment.create({
      data: { userId: A, courseId: aCourse, title: "Alpha quiz", dueAt: new Date() },
    });
    actAs(A);
  });

  it.each([undefined, null, {}, { not: "" }])(
    "%j completes and updates none of the caller's own rows",
    async (crafted) => {
      const before = await ownAssignments();
      const id = crafted as unknown as string;

      expect(await completeAssignment(id)).toEqual(NOT_FOUND);
      expect(await updateAssignment(id, input(aCourse))).toEqual(NOT_FOUND);

      expect(await ownAssignments()).toEqual(before);
    },
  );
});

describe("another account's ids inside the input", () => {
  const assignmentsOfBoth = () =>
    prisma.assignment.findMany({ where: { userId: { in: [A, B] } }, orderBy: { id: "asc" } });

  it.each([
    ["creating on", (courseId: string) => createAssignment(input(courseId))],
    ["moving onto", (courseId: string) => updateAssignment(bAssignment, input(courseId))],
  ])("refuses %s its Course, as for a nonexistent Course", async (_name, attempt) => {
    const before = await assignmentsOfBoth();
    const refusal = "Choose a course for this assignment.";

    await expect(attempt(aCourse)).rejects.toThrow(refusal);
    await expect(attempt(NO_SUCH_ID)).rejects.toThrow(refusal);

    expect(await assignmentsOfBoth()).toEqual(before);
  });

  it.each([{}, { not: "" }])("%j is not taken for a Course", async (crafted) => {
    const before = await assignmentsOfBoth();

    await expect(createAssignment(input(crafted as unknown as string))).rejects.toThrow(
      "Choose a course for this assignment.",
    );

    expect(await assignmentsOfBoth()).toEqual(before);
  });

  it("ignores a userId, so an Assignment can't be planted on or handed to another account", async () => {
    const smuggled = { ...input(bCourse, "Planted"), userId: A };

    await createAssignment(smuggled);
    await updateAssignment(bAssignment, smuggled);

    expect(await prisma.assignment.count({ where: { userId: A } })).toBe(1);
    expect(await prisma.assignment.count({ where: { userId: B, title: "Planted" } })).toBe(2);
  });
});

// A page is an async function returning elements; everything it hands to the browser is in
// their props, so the serialised tree is what the account gets to see.
const rendered = async (page: Promise<unknown>) => JSON.stringify(await page);
const assignmentsPage = (query: Record<string, string> = {}) =>
  AssignmentsPage({ searchParams: Promise.resolve(query) });

describe("what an account's pages show", () => {
  it.each([
    // Includes the header search's list, the next-due panel and the courses grid.
    ["the Dashboard", () => DashboardPage()],
    ["Assignments", () => assignmentsPage()],
    ["the Calendar", () => CalendarPage()],
    ["Courses", () => CoursesPage()],
  ])("%s has nothing of another account's", async (_name, page) => {
    const html = await rendered(page());

    expect(html).toContain("Bravo");
    expect(html).not.toContain("Alpha");
    expect(html).not.toContain(aAssignment);
    expect(html).not.toContain(aCourse);
  });

  it("counts only its own Assignments on the Dashboard", async () => {
    const html = await rendered(DashboardPage());

    expect(html).toContain('"openCount":1,"courseCount":1');
    expect(html).toContain('"dueThisWeek":1');
    expect(html).not.toContain('"count":2'); // the week strip
  });

  it("counts only its own Assignments on a Course card", async () => {
    expect(await rendered(CoursesPage())).toContain('"openAssignments":1');
  });

  it("opens and filters nothing for another account's ids in the Assignments URL", async () => {
    const html = await rendered(assignmentsPage({ course: aCourse, assignment: aAssignment }));

    expect(html).toContain('"courseFilter":null');
    expect(html).toContain("Bravo lab");
    expect(html).not.toContain("Alpha");
  });
});

describe("dropping a Course", () => {
  it("neither reports nor deletes another account's Assignments", async () => {
    expect(await getCourseDropImpact(aCourse)).toBeNull();
    expect(await getCourseDropImpact(NO_SUCH_ID)).toBeNull();

    await deleteCourse(aCourse);

    expect(await row(aAssignment)).not.toBeNull();
    expect(await getCourseDropImpact(bCourse)).toMatchObject({ assignments: 1 });
  });
});

describe("Reminders", () => {
  // 09:00 in the default timezone (America/Chicago), after the 08:00 Morning Reminder.
  const now = new Date("2027-01-15T15:00:00Z");
  const dueToday = new Date("2027-01-15T22:00:00Z");

  /** Ticks once and returns the body pushed to each of this run's devices, by account. */
  async function remind() {
    const bodies: Record<string, string> = {};
    await runReminderTick({
      deps: {
        now: () => now,
        sender: async ({ endpoint }, body) => {
          if (endpoint.includes(RUN)) bodies[endpoint.split("/").pop()!] = JSON.parse(body).body;
        },
      },
    });
    return bodies;
  }

  beforeEach(async () => {
    for (const [userId, device] of [
      [A, "a"],
      [B, "b"],
    ]) {
      await prisma.user.update({ where: { id: userId }, data: { remindersEnabled: true } });
      await prisma.pushSubscription.create({
        data: { userId, endpoint: `https://push.example/${RUN}/${device}`, p256dh: "p", auth: "a" },
      });
    }
    await prisma.assignment.updateMany({ where: { userId: A }, data: { dueAt: dueToday } });
    await prisma.assignment.create({
      data: { userId: A, courseId: aCourse, title: "Alpha quiz", dueAt: dueToday },
    });
  });

  it("counts each account's own Assignments, for its own devices", async () => {
    await prisma.assignment.updateMany({ where: { userId: B }, data: { dueAt: dueToday } });

    expect(await remind()).toEqual({ a: "2 assignments due today", b: "1 assignment due today" });
  });

  it("sends nothing to an account with nothing due, whatever others have", async () => {
    await prisma.assignment.deleteMany({ where: { userId: B } });

    expect(await remind()).toEqual({ a: "2 assignments due today" });
  });
});
